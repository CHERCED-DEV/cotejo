import { fold, sha256Hex, tokenize } from 'cotejo-core'
import { pairKey } from './candidates.js'
import type { Candidate, NliOptions, NliPair, NliRanking, NliScores, RankedPair } from './types.js'

const MODAL = /(?<![\p{L}])(?:NO\s+)?(?:DEBE|DEBEN|DEBERÁ|DEBERÁN|PUEDE|PUEDEN|MUST|SHALL|SHOULD|MAY|NOT)(?![\p{L}])/gu
const STOP = new Set(['el', 'la', 'los', 'las', 'de', 'del', 'en', 'un', 'una', 'que', 'y', 'o', 'a', 'al', 'con', 'por', 'para', 'se', 'su', 'debe', 'deben', 'no', 'sistema', 'the', 'of', 'and', 'to', 'a', 'must', 'shall', 'not', 'system', 'be'])

export function lowercaseModals(text: string): string {
  return text.replace(MODAL, (m) => m.toLowerCase())
}

function contentWords(text: string): Set<string> {
  return new Set(
    tokenize(fold(text))
      .filter((t) => t.kind === 'word' && t.value.length > 2 && !STOP.has(t.value))
      .map((t) => t.value),
  )
}

export function lexicalOverlap(a: string, b: string): number {
  const x = contentWords(a)
  const y = contentWords(b)
  let inter = 0
  for (const w of x) if (y.has(w)) inter++
  const union = x.size + y.size - inter
  return union === 0 ? 0 : inter / union
}

const argmax = (s: NliScores): keyof NliScores => (s.contradiction >= s.entailment && s.contradiction >= s.neutral ? 'contradiction' : s.entailment >= s.neutral ? 'entailment' : 'neutral')
const r3 = (n: number) => Math.round(n * 1000) / 1000
const round = (s: NliScores): NliScores => ({ entailment: r3(s.entailment), neutral: r3(s.neutral), contradiction: r3(s.contradiction) })

export function limitNeighbors(candidates: readonly Candidate[], k: number): Candidate[] {
  const byUnit = new Map<string, Candidate[]>()
  for (const c of candidates) {
    for (const key of [c.a.key, c.b.key]) {
      const list = byUnit.get(key)
      if (list) list.push(c)
      else byUnit.set(key, [c])
    }
  }
  const keep = new Set<Candidate>()
  for (const list of byUnit.values()) {
    list.sort((x, y) => y.cosine - x.cosine || (pairKey(x.a, x.b) < pairKey(y.a, y.b) ? -1 : 1))
    for (const c of list.slice(0, k)) keep.add(c)
  }
  return candidates.filter((c) => keep.has(c))
}

export async function nliRank(candidates: readonly Candidate[], options: NliOptions): Promise<NliRanking> {
  const cuts = options.cuts ?? {}
  const k = cuts.k ?? 3
  const batchSize = cuts.batchSize ?? 16
  const prep = options.lowercaseModals === false ? (t: string) => t : lowercaseModals
  const cache = cuts.cache ?? new Map<string, NliScores>()
  const stats = { candidates: candidates.length, afterK: 0, afterLexical: 0, inferences: 0, cacheHits: 0, batches: 0 }
  const limited = limitNeighbors(candidates, k)
  stats.afterK = limited.length
  const filtered = cuts.lexicalFilter === false ? limited : limited.filter((c) => lexicalOverlap(c.a.text, c.b.text) > 0)
  stats.afterLexical = filtered.length

  const cacheKey = (p: NliPair) => sha256Hex(`${options.model.id}\u0000${p.premise}\u0000${p.hypothesis}`)
  const run = async (pairs: readonly NliPair[]): Promise<NliScores[]> => {
    const results: Array<NliScores | null> = pairs.map((p) => {
      const hit = cache.get(cacheKey(p))
      if (hit) stats.cacheHits++
      return hit ?? null
    })
    const pending = pairs.map((p, i) => ({ p, i })).filter(({ i }) => results[i] === null)
    if (cuts.lengthBatches !== false) pending.sort((x, y) => x.p.premise.length + x.p.hypothesis.length - (y.p.premise.length + y.p.hypothesis.length) || x.i - y.i)
    for (let s = 0; s < pending.length; s += batchSize) {
      const chunk = pending.slice(s, s + batchSize)
      const out = await options.model.classify(chunk.map((c) => c.p))
      stats.batches++
      stats.inferences += chunk.length
      chunk.forEach((c, j) => {
        const scores = out[j] as NliScores
        results[c.i] = scores
        cache.set(cacheKey(c.p), scores)
      })
    }
    return results as NliScores[]
  }

  const forwardPairs = filtered.map((c) => ({ premise: prep(c.a.text), hypothesis: prep(c.b.text) }))
  const forward = await run(forwardPairs)
  const needBack = filtered.map((_, i) => cuts.oneDirectionFirst === false || argmax(forward[i] as NliScores) !== 'neutral')
  const backPairs = filtered.flatMap((c, i) => (needBack[i] ? [{ premise: prep(c.b.text), hypothesis: prep(c.a.text) }] : []))
  const backward = await run(backPairs)
  let bi = 0
  const ranked: RankedPair[] = filtered.map((c, i) => {
    const f = forward[i] as NliScores
    const b = needBack[i] ? (backward[bi++] as NliScores) : null
    return {
      a: c.a,
      b: c.b,
      cosine: c.cosine,
      forward: round(f),
      backward: b ? round(b) : null,
      contradiction: r3(Math.max(f.contradiction, b?.contradiction ?? 0)),
      entailment: r3(b ? Math.min(f.entailment, b.entailment) : 0),
    }
  })
  const byKey = (x: RankedPair, y: RankedPair) => (pairKey(x.a, x.b) < pairKey(y.a, y.b) ? -1 : 1)
  const contradictions = ranked.filter((r) => r.contradiction > 0).sort((x, y) => y.contradiction - x.contradiction || byKey(x, y))
  const nearDuplicates = ranked.filter((r) => r.entailment > 0).sort((x, y) => y.entailment - x.entailment || y.cosine - x.cosine || byKey(x, y))
  return { contradictions, nearDuplicates, stats }
}

