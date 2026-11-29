import type { Unit } from '../ingest.js'
import { tokenize, type LexiconSets } from '../text.js'
import { MAX_EVIDENCE, unitPairKey, type RuleContext } from './context.js'

const NON_WORD = /[^\p{L}\p{N}_]+/gu
const ID_LIKE = /(?<![\p{L}\p{N}_])(?:[a-z][a-z0-9]{0,7}-\d+(?:\.\d+)*[a-z]?|[a-z]{1,4}\d{2,}[a-z]?)(?![\p{L}\p{N}_])/gu
const NUMBER = /(?<![\p{L}\p{N}_])\d+(?:[.,]\d+)*(?![\p{L}\p{N}_])/gu
const NON_SKELETON = /[^\p{L}\p{N}_§#]+/gu

function legacyTokens(u: Unit) {
  return tokenize(u.foldedText.slice(u.bodyStart)).filter((t) => t.kind !== 'punct')
}

function legacyNorm(u: Unit): string {
  return legacyTokens(u)
    .map((t) => t.value)
    .join(' ')
}

function legacySkel(u: Unit): string {
  return legacyTokens(u)
    .map((t) => (t.kind === 'id' ? '§' : t.kind === 'num' ? '#' : t.value))
    .join(' ')
}

const SCOPE = new Set(['requirement', 'criterion', 'story', 'question', 'task', 'item', 'row'])

function shingles(text: string, k: number, dict: Map<string, number>): number[] {
  const set = new Set<number>()
  for (let i = 0; i + k <= text.length; i++) {
    const s = text.slice(i, i + k)
    let id = dict.get(s)
    if (id === undefined) {
      id = dict.size
      dict.set(s, id)
    }
    set.add(id)
  }
  return [...set]
}

function intersectSorted(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let i = 0
  let j = 0
  let n = 0
  while (i < a.length && j < b.length) {
    const x = a[i] as number
    const y = b[j] as number
    if (x === y) {
      n++
      i++
      j++
    } else if (x < y) i++
    else j++
  }
  return n
}

function differenceIsTrivial(a: string, b: string, lex: LexiconSets): boolean {
  const count = new Map<string, number>()
  for (const w of a.split(' ')) count.set(w, (count.get(w) ?? 0) + 1)
  for (const w of b.split(' ')) count.set(w, (count.get(w) ?? 0) - 1)
  for (const [w, c] of count) {
    if (c === 0) continue
    if (w === '§' || w === '#' || lex.negations.has(w) || lex.modals.has(w)) continue
    return false
  }
  return true
}

function groupBy(items: ReadonlyArray<{ u: Unit; norm: string; skel: string }>, key: (c: { u: Unit; norm: string; skel: string }) => string): Map<string, Unit[]> {
  const out = new Map<string, Unit[]>()
  for (const c of items) {
    const k = key(c)
    const list = out.get(k)
    if (list) list.push(c.u)
    else out.set(k, [c.u])
  }
  return out
}

export function duplicateRules(ctx: RuleContext, valueConflicts: ReadonlySet<string> = new Set()): void {
  const { doc } = ctx
  const exact = ctx.rule('duplicates.exact')
  const near = ctx.rule('duplicates.near-exact')
  if (!exact && !near) return
  const minWords = Number(ctx.param(exact ?? (near as NonNullable<typeof near>), 'minWords', 4))
  const candidates: Array<{ u: Unit; norm: string; skel: string }> = []
  for (const u of doc.units) {
    if (!SCOPE.has(u.kind)) continue
    const body = u.foldedText.slice(u.bodyStart)
    const norm = body.replace(NON_WORD, ' ').trim()
    if (norm.split(' ').length < minWords) continue
    const skel = body.replace(ID_LIKE, ' § ').replace(NUMBER, ' # ').replace(NON_SKELETON, ' ').trim()
    candidates.push({ u, norm, skel })
  }
  const byText = groupBy(candidates, (c) => c.norm)
  if (exact) {
    const unlabeledSeverity = ctx.param(exact, 'unlabeledSeverity', 'note') as 'note' | 'warning' | 'error'
    for (const units of byText.values()) {
      if (units.length < 2) continue
      const labeled = units.filter((u) => u.unitId !== null).length
      ctx.emit(
        exact,
        units.slice(0, MAX_EVIDENCE).map((u) => ctx.evidence({ unit: u.index })),
        [legacyNorm(units[0] as Unit)],
        { components: { copies: units.length }, severity: labeled >= 2 ? exact.severity : unlabeledSeverity },
      )
    }
  }
  if (!near) return
  const threshold = Number(ctx.param(near, 'threshold', 0.9))
  const k = Number(ctx.param(near, 'shingle', 5))
  const dict = new Map<string, number>()
  const bySkel = groupBy(candidates, (c) => c.skel)
  const items = [...bySkel.keys()].map((norm) => ({ norm, sh: shingles(norm, k, dict), units: bySkel.get(norm) as Unit[] }))
  const freq = new Map<number, number>()
  for (const it of items) for (const s of it.sh) freq.set(s, (freq.get(s) ?? 0) + 1)
  const tokensByFreq = [...freq.keys()].sort((a, b) => (freq.get(a) as number) - (freq.get(b) as number) || a - b)
  const rank = new Int32Array(dict.size)
  tokensByFreq.forEach((tok, r) => {
    rank[tok] = r
  })
  const ordered = items
    .filter((it) => it.sh.length > 0)
    .map((it) => ({ ...it, toks: Int32Array.from(it.sh, (s) => rank[s] as number).sort() }))
    .sort((a, b) => a.toks.length - b.toks.length || (a.norm < b.norm ? -1 : 1))
  const n = ordered.length
  const index = new Map<number, number[]>()
  const count = new Int32Array(n)
  const mark = new Int32Array(n)
  const pairs: Array<[number, number, number]> = []
  const eps = 1e-9
  for (let idx = 0; idx < n; idx++) {
    const x = (ordered[idx] as (typeof ordered)[number]).toks
    const size = x.length
    const probe = size - Math.ceil(threshold * size - eps) + 1
    const touched: number[] = []
    for (let i = 0; i < probe; i++) {
      const list = index.get(x[i] as number)
      if (!list) continue
      for (let e = 0; e < list.length; e += 2) {
        const y = list[e] as number
        const j = list[e + 1] as number
        if (mark[y] !== idx + 1) {
          mark[y] = idx + 1
          count[y] = 0
          touched.push(y)
        }
        if ((count[y] as number) < 0) continue
        const ySize = (ordered[y] as (typeof ordered)[number]).toks.length
        if (ySize < threshold * size - eps) {
          count[y] = -1
          continue
        }
        const alpha = Math.ceil((threshold / (1 + threshold)) * (size + ySize) - eps)
        const ubound = 1 + Math.min(size - i - 1, ySize - j - 1)
        if ((count[y] as number) + ubound >= alpha) count[y] = (count[y] as number) + 1
        else count[y] = -1
      }
    }
    for (const y of touched) {
      if ((count[y] as number) <= 0) continue
      const yt = (ordered[y] as (typeof ordered)[number]).toks
      const inter = intersectSorted(x, yt)
      const jaccard = inter / (size + yt.length - inter)
      if (jaccard >= threshold - eps) pairs.push([y, idx, jaccard])
    }
    const mid = size - Math.ceil(((2 * threshold) / (1 + threshold)) * size - eps) + 1
    for (let i = 0; i < mid; i++) {
      const tok = x[i] as number
      const list = index.get(tok)
      if (list) list.push(idx, i)
      else index.set(tok, [idx, i])
    }
  }
  for (const [ai, bi, jaccard] of pairs) {
    const a = ordered[ai] as (typeof ordered)[number]
    const b = ordered[bi] as (typeof ordered)[number]
    const ua = a.units[0] as Unit
    const ub = b.units[0] as Unit
    if (differenceIsTrivial(a.norm, b.norm, ctx.lex)) continue
    if (valueConflicts.has(unitPairKey(ua.index, ub.index))) continue
    const [first, second] = ua.index < ub.index ? [ua, ub] : [ub, ua]
    ctx.emit(
      near,
      [ctx.evidence({ unit: first.index }), ctx.evidence({ unit: second.index })],
      [[legacySkel(ua), legacySkel(ub)].sort()],
      { components: { jaccard, threshold, shingle: k } },
    )
  }
}
