import type { Unit } from '../ingest.js'
import { fold } from '../text.js'
import { MAX_EVIDENCE, type EvidenceRef, type RuleContext } from './context.js'

const ACRONYM = /(?<![\p{L}\p{N}_-])(\p{Lu}[\p{Lu}\d]{0,4}\p{Lu})(s)?(?![\p{L}\p{N}_]|-\d)/gu
const ROMAN = /^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function termPattern(term: string, flexible: boolean): string {
  const words = fold(term)
    .split(/[\s-]+/)
    .filter(Boolean)
    .map(escapeRe)
  return words.join(flexible ? '[\\s-]?' : '\\s+')
}

function mostlyUppercase(text: string): boolean {
  if (text.length < 20) return false
  const upper = text.replace(/[^p{Lu}]+/gu, '').length
  if (upper < 15) return false
  const letters = text.replace(/[^p{L}]+/gu, '').length
  return letters > 20 && upper / letters > 0.6
}

export function glossaryRules(ctx: RuleContext): void {
  const { doc, lex } = ctx
  const glossaryUnits = new Set(doc.glossary.map((g) => g.unit))

  const acr = ctx.rule('glossary.undefined-acronym')
  if (acr) {
    const known = new Set(ctx.dicts.flatMap((d) => d.knownAcronyms).map((a) => a.toUpperCase()))
    const pending = new Set(ctx.dicts.flatMap((d) => d.pendingMarkers).filter((m) => m === m.toUpperCase()))
    for (const g of doc.glossary) if (/^\p{Lu}[\p{Lu}\d]*$/u.test(g.term)) known.add(g.term)
    const hits = new Map<string, EvidenceRef[]>()
    for (const u of doc.units) {
      if (glossaryUnits.has(u.index) || mostlyUppercase(u.prose)) continue
      const seenInUnit = new Set<string>()
      for (const m of u.prose.matchAll(ACRONYM)) {
        const a = m[1] as string
        if (seenInUnit.has(a)) continue
        if (known.has(a) || doc.acronymDefs.has(a) || doc.knownPrefixes.has(a) || pending.has(a)) continue
        const f = fold(a)
        if (lex.modals.has(f) || lex.negations.has(f) || lex.stopwords.has(f) || lex.units.has(f) || ROMAN.test(a)) continue
        seenInUnit.add(a)
        const list = hits.get(a) ?? []
        list.push({ unit: u.index, offset: m.index })
        hits.set(a, list)
      }
    }
    for (const [a, refs] of hits) {
      ctx.emit(
        acr,
        refs.slice(0, MAX_EVIDENCE).map((r) => ctx.evidence(r)),
        [a],
        { components: { acronym: a, occurrences: refs.length } },
      )
    }
  }

  const unusedTerm = ctx.rule('glossary.unused-term')
  const unusedAcr = ctx.rule('glossary.unused-acronym')
  const variant = ctx.rule('glossary.term-variant')
  if ((unusedTerm || unusedAcr || variant) && doc.glossary.length > 0) {
    const bodyUnits = doc.units.filter((u: Unit) => !glossaryUnits.has(u.index))
    const starts: number[] = []
    let body = ''
    for (const u of bodyUnits) {
      starts.push(body.length)
      body += `${u.foldedText}\n`
    }
    const unitAt = (offset: number): number => {
      let lo = 0
      let hi = starts.length - 1
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1
        if ((starts[mid] as number) <= offset) lo = mid
        else hi = mid - 1
      }
      return lo
    }
    const seenTerms = new Set<string>()
    for (const g of doc.glossary) {
      const key = fold(g.term)
      if (seenTerms.has(key)) continue
      seenTerms.add(key)
      const used = new RegExp(`(?<![\\p{L}\\p{N}])${termPattern(g.term, true)}(?:s|es)?(?![\\p{L}\\p{N}])`, 'u').test(body)
      const rule = g.acronym ? unusedAcr : unusedTerm
      if (!used && rule) ctx.emit(rule, [ctx.evidence({ unit: g.unit })], [key], { components: { term: g.term } })
      if (!variant || !/[\s-]/.test(g.term.trim())) continue
      const re = new RegExp(`(?<![\\p{L}\\p{N}])${termPattern(g.term, true)}(?:s|es)?(?![\\p{L}\\p{N}])`, 'gu')
      const canonical = fold(g.term).replace(/\s+/g, ' ')
      const refs: EvidenceRef[] = []
      const forms = new Set<string>()
      for (const m of body.matchAll(re)) {
        const form = m[0].replace(/\s+/g, ' ')
        if (form === canonical || form === `${canonical}s` || form === `${canonical}es`) continue
        const bi = unitAt(m.index)
        const u = bodyUnits[bi] as Unit
        const offset = m.index - (starts[bi] as number)
        forms.add(u.text.slice(offset, offset + m[0].length))
        refs.push({ unit: u.index, offset })
      }
      if (refs.length > 0) {
        ctx.emit(variant, refs.slice(0, MAX_EVIDENCE).map((r) => ctx.evidence(r)), [key], {
          components: { term: g.term, variants: [...forms].sort().join(', '), occurrences: refs.length },
        })
      }
    }
  }
}
