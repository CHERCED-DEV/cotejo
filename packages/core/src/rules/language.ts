import type { Unit } from '../ingest.js'
import { phraseRegex } from '../text.js'
import type { Dictionary, RuleSet } from '../types.js'
import type { RuleContext } from './context.js'

export const LANGUAGE_RULES: ReadonlyArray<[string, keyof Dictionary]> = [
  ['language.vague', 'vague'],
  ['language.subjective', 'subjective'],
  ['language.loophole', 'loopholes'],
  ['language.superlative', 'superlatives'],
  ['language.open-ended', 'openEnded'],
  ['language.and-or', 'andOr'],
  ['language.vague-quantifier', 'vagueQuantifiers'],
]

const QUOTED = /«[^»\n]*»|“[^”\n]*”|"[^"\n]*"/g

export function maskQuotes(prose: string): string {
  return prose.replace(QUOTED, (m) => ' '.repeat(m.length))
}

const compiled = new WeakMap<RuleSet['dictionaries'][keyof RuleSet['dictionaries']], Map<string, RegExp | null>>()

function regexFor(dict: Dictionary, key: keyof Dictionary): RegExp | null {
  let cache = compiled.get(dict)
  if (!cache) {
    cache = new Map()
    compiled.set(dict, cache)
  }
  if (!cache.has(key)) cache.set(key, phraseRegex(dict[key] as readonly string[]))
  return cache.get(key) ?? null
}

export function languageRules(ctx: RuleContext): void {
  const active = LANGUAGE_RULES.map(([id, key]) => [ctx.rule(id), regexFor(ctx.dict, key)] as const).filter(([r, re]) => r !== null && re !== null)
  if (active.length === 0) return
  for (const u of ctx.doc.units as Unit[]) {
    const folded = maskQuotes(u.foldedProse)
    for (const [rule, re] of active) {
      if (!rule || !re) continue
      re.lastIndex = 0
      const seen = new Set<string>()
      let m: RegExpExecArray | null
      while ((m = re.exec(folded)) !== null) {
        if (m[0].length === 0) {
          re.lastIndex++
          continue
        }
        const k = m[0].replace(/\s+/g, ' ')
        if (seen.has(k)) continue
        seen.add(k)
        const term = u.text.slice(m.index, m.index + m[0].length)
        ctx.emit(rule, [ctx.evidence({ unit: u.index, offset: m.index })], [u.key, k], { components: { term } })
      }
    }
  }
}
