import type { DocModel, Unit } from '../ingest.js'
import { parseNumber, sentenceSpans, tokenize, type LexiconSets, type Token } from '../text.js'
import type { Lang } from '../types.js'
import { MAX_EVIDENCE, unitPairKey, type EvidenceRef, type RuleContext } from './context.js'

export type Quantity = { raw: string; value: number; unit: string | null; dimension: string | null; normalized: number; offset: number; label: boolean }

export type Statement = {
  unit: number
  offset: number
  tokens: Token[]
  content: string[]
  negated: boolean
  masked: string
  quantities: Quantity[]
}

const YEAR = /^(19|20)\d\d$/

export function buildStatements(doc: DocModel, lex: LexiconSets, lang: Lang): Statement[] {
  const out: Statement[] = []
  for (const u of doc.units as Unit[]) {
    const body = u.prose.slice(u.bodyStart)
    const foldedBody = u.foldedProse.slice(u.bodyStart)
    for (const [a, b] of sentenceSpans(body)) {
      const offset = u.bodyStart + a
      const folded = foldedBody.slice(a, b)
      const tokens = tokenize(folded)
      const content: string[] = []
      let negated = false
      const maskedParts: string[] = []
      const quantities: Quantity[] = []
      for (let i = 0; i < tokens.length; i++) {
        const t = tokens[i] as Token
        if (t.kind === 'punct') continue
        if (t.kind === 'word') {
          if (lex.negations.has(t.value)) {
            negated = true
            continue
          }
          if (lex.modals.has(t.value)) continue
          maskedParts.push(t.value)
          if (!lex.stopwords.has(t.value) && t.value.length > 1) content.push(t.value)
          continue
        }
        if (t.kind === 'id') {
          maskedParts.push(t.value)
          content.push(t.value)
          continue
        }
        const prev = previousWord(tokens, i)
        const isLabel = (prev !== null && lex.labelWords.has(prev)) || YEAR.test(t.value) || /^0\d/.test(t.value)
        const value = parseNumber(t.value, lang)
        if (value === null || isLabel) {
          maskedParts.push(t.value)
          content.push(t.value)
          if (value !== null) quantities.push({ raw: t.value, value, unit: null, dimension: null, normalized: value, offset: offset + t.start, label: true })
          continue
        }
        const next = tokens[i + 1]
        let unitName: string | null = null
        let dimension: string | null = null
        let factor = 1
        if (next && (next.kind === 'word' || next.value === '%')) {
          const known = lex.units.get(next.value)
          if (known) {
            unitName = next.value
            dimension = known.dimension
            factor = known.factor
            i++
          } else if (next.kind === 'word' && !lex.stopwords.has(next.value) && !lex.modals.has(next.value) && !lex.negations.has(next.value)) {
            unitName = next.value
          }
        }
        maskedParts.push(dimension ? `#${dimension}` : '#')
        if (unitName && !dimension) {
          maskedParts.push(unitName)
          content.push(unitName)
          i++
        }
        quantities.push({ raw: unitName ? `${t.value} ${unitName}` : t.value, value, unit: unitName, dimension, normalized: value * factor, offset: offset + t.start, label: false })
      }
      out.push({ unit: u.index, offset, tokens, content, negated, masked: maskedParts.join(' '), quantities })
    }
  }
  return out
}

function previousWord(tokens: readonly Token[], i: number): string | null {
  for (let k = i - 1; k >= 0; k--) {
    const t = tokens[k] as Token
    if (t.kind === 'punct') continue
    return t.kind === 'word' ? t.value : null
  }
  return null
}

const fmt = (n: number) => String(Math.round(n * 1e6) / 1e6)

export function statementRules(ctx: RuleContext, statements: readonly Statement[]): Set<string> {
  const valuePairs = new Set<string>()
  const valueRule = ctx.rule('conflict.value')
  const mixedRule = ctx.rule('numbers.mixed-units')
  if (valueRule || mixedRule) {
    const minWords = Number(ctx.param(valueRule ?? (mixedRule as NonNullable<typeof mixedRule>), 'minContentWords', 4))
    const groups = new Map<string, Statement[]>()
    for (const s of statements) {
      if (!s.quantities.some((q) => !q.label)) continue
      if (s.content.length < minWords) continue
      const list = groups.get(s.masked)
      if (list) list.push(s)
      else groups.set(s.masked, [s])
    }
    for (const [masked, group] of groups) {
      const members = dedupeUnits(group)
      if (members.length < 2) continue
      const tuples = new Map<string, Statement[]>()
      for (const s of members) {
        const key = s.quantities
          .filter((q) => !q.label)
          .map((q) => `${q.dimension ?? q.unit ?? ''}:${fmt(q.normalized)}`)
          .join('|')
        tuples.set(key, [...(tuples.get(key) ?? []), s])
      }
      if (tuples.size >= 2 && valueRule) {
        const variants = [...tuples.values()]
        for (let x = 0; x < variants.length; x++) for (let y = x + 1; y < variants.length; y++) for (const s of variants[x] as Statement[]) for (const t of variants[y] as Statement[]) valuePairs.add(unitPairKey(s.unit, t.unit))
        const values = variants.map((ss) => describe(ss[0] as Statement)).join(' | ')
        const refs: EvidenceRef[] = members.slice(0, MAX_EVIDENCE).map((s) => ({ unit: s.unit, offset: s.offset }))
        ctx.emit(
          valueRule,
          refs.map((r) => ctx.evidence(r)),
          [masked, members.map((s) => (ctx.doc.units[s.unit] as Unit).key).sort()],
          { components: { maskedPhrase: masked, values, variants: tuples.size } },
        )
      }
      if (mixedRule) {
        for (const ss of tuples.values()) {
          const units = new Set(ss.map((s) => s.quantities.filter((q) => !q.label).map((q) => q.unit ?? '').join('|')))
          if (ss.length < 2 || units.size < 2) continue
          ctx.emit(
            mixedRule,
            ss.slice(0, MAX_EVIDENCE).map((s) => ctx.evidence({ unit: s.unit, offset: s.offset })),
            [masked, ss.map((s) => (ctx.doc.units[s.unit] as Unit).key).sort()],
            { components: { maskedPhrase: masked, values: ss.map(describe).join(' | ') } },
          )
        }
      }
    }
  }

  const polarity = ctx.rule('conflict.polarity')
  if (polarity) {
    const minWords = Number(ctx.param(polarity, 'minContentWords', 3))
    const groups = new Map<string, Statement[]>()
    for (const s of statements) {
      if (s.content.length < minWords) continue
      const sig = [...new Set(s.content)].sort().join(' ')
      const list = groups.get(sig)
      if (list) list.push(s)
      else groups.set(sig, [s])
    }
    for (const [sig, group] of groups) {
      const members = dedupeUnits(group)
      const neg = members.filter((s) => s.negated)
      const pos = members.filter((s) => !s.negated)
      if (neg.length === 0 || pos.length === 0) continue
      const ordered = [...pos, ...neg].sort((a, b) => a.unit - b.unit)
      ctx.emit(
        polarity,
        ordered.slice(0, MAX_EVIDENCE).map((s) => ctx.evidence({ unit: s.unit, offset: s.offset })),
        [sig, ordered.map((s) => (ctx.doc.units[s.unit] as Unit).key).sort()],
        { components: { signature: sig, affirmed: pos.length, negated: neg.length, negatedUnits: neg.map((s) => (ctx.doc.units[s.unit] as Unit).unitId ?? `L${(ctx.doc.units[s.unit] as Unit).line}`).join(',') } },
      )
    }
  }

  const unitless = ctx.rule('numbers.unitless-dimension')
  if (unitless) {
    const { lex } = ctx
    for (const s of statements) {
      if (!s.tokens.some((t) => t.kind === 'word' && lex.dimensionWords.has(t.value))) continue
      for (let i = 0; i < s.tokens.length; i++) {
        const t = s.tokens[i] as Token
        if (t.kind !== 'num') continue
        const q = s.quantities.find((x) => x.offset === s.offset + t.start)
        if (!q || q.label || q.unit) continue
        if (rangeHasUnit(s.tokens, i, lex)) continue
        if (!dimensionInClause(s.tokens, i, lex, Number(ctx.param(unitless, 'window', 15)))) continue
        const u = ctx.doc.units[s.unit] as Unit
        ctx.emit(unitless, [ctx.evidence({ unit: s.unit, offset: q.offset })], [u.key, s.masked, t.value], { components: { number: t.value } })
      }
    }
  }
  return valuePairs
}

const CLAUSE_BREAK = new Set([',', ';', ':', '(', ')', '—', '–', '[', ']'])

function dimensionInClause(tokens: readonly Token[], i: number, lex: LexiconSets, window: number): boolean {
  for (let k = i - 1; k >= 0 && i - k <= window; k--) {
    const t = tokens[k] as Token
    if (t.kind === 'punct' && CLAUSE_BREAK.has(t.value)) return false
    if (t.kind === 'word' && lex.dimensionWords.has(t.value)) return true
  }
  return false
}

function rangeHasUnit(tokens: readonly Token[], i: number, lex: LexiconSets): boolean {
  const a = tokens[i + 1]
  const b = tokens[i + 2]
  const c = tokens[i + 3]
  if (!a || !b || b.kind !== 'num') return false
  if (!['a', 'y', 'o', 'to', 'and', 'or', '-', '–', 'hasta', 'al'].includes(a.value)) return false
  return !!c && (lex.units.has(c.value) || (c.kind === 'word' && !lex.stopwords.has(c.value)))
}

function dedupeUnits(group: readonly Statement[]): Statement[] {
  const seen = new Set<number>()
  return group.filter((s) => (seen.has(s.unit) ? false : (seen.add(s.unit), true)))
}

function describe(s: Statement): string {
  return s.quantities
    .filter((q) => !q.label)
    .map((q) => q.raw)
    .join(', ')
}
