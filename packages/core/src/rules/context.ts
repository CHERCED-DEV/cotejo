import { makeFinding, renderTemplate } from '../findings.js'
import { positionAt, unitBody, type DocModel, type Unit } from '../ingest.js'
import { lexiconSets, type LexiconSets } from '../text.js'
import type { Dictionary, Evidence, Finding, Lang, Profile, RuleDefinition, RuleParam, RuleSet, Severity } from '../types.js'

export type EvidenceRef = { unit: number; offset?: number; fragment?: string }

export type EmitExtra = {
  components?: Record<string, number | string>
  vars?: Record<string, string | number>
  langVars?: Partial<Record<Lang, Record<string, string | number>>>
  severity?: Severity
}

export type RuleContext = {
  doc: DocModel
  lang: Lang
  profile: Profile | null
  dict: Dictionary
  dicts: readonly Dictionary[]
  lex: LexiconSets
  rule(id: string): RuleDefinition | null
  param<T extends RuleParam>(rule: RuleDefinition, name: string, fallback: T): T
  evidence(ref: EvidenceRef): Evidence
  docEvidence(line: number, column: number, fragment: string): Evidence
  emit(rule: RuleDefinition, evidence: Evidence[], key: readonly unknown[], extra?: EmitExtra): void
  phrase(rule: RuleDefinition, name: string, vars: Readonly<Record<string, string | number>>): Record<Lang, string>
  findings: Finding[]
}

const MAX_FRAGMENT = 240

export function clip(text: string, max = MAX_FRAGMENT): string {
  const t = text.replace(/\s+/g, ' ').trim()
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`
}

export function createContext(doc: DocModel, rules: RuleSet, lang: Lang, profile: Profile | null): RuleContext {
  const other: Lang = lang === 'es' ? 'en' : 'es'
  const dict = rules.dictionaries[lang]
  const dicts = [dict, rules.dictionaries[other]]
  const byId = new Map(rules.rules.map((r) => [r.id, r]))
  const findings: Finding[] = []
  return {
    doc,
    lang,
    profile,
    dict,
    dicts,
    lex: lexiconSets(dicts),
    findings,
    rule(id) {
      const r = byId.get(id)
      if (!r || !r.enabled) return null
      if (r.profiles && (profile === null || !r.profiles.includes(profile))) return null
      return r
    },
    param<T extends RuleParam>(rule: RuleDefinition, name: string, fallback: T): T {
      const v = rule.params[name]
      return (v === undefined ? fallback : v) as T
    },
    evidence(ref) {
      const u = doc.units[ref.unit] as Unit
      const pos = ref.offset !== undefined ? positionAt(u, ref.offset) : positionAt(u, u.bodyStart)
      return { file: doc.path, line: pos.line, column: pos.column, unitId: u.unitId, fragment: clip(ref.fragment ?? unitBody(u)) }
    },
    docEvidence(line, column, fragment) {
      return { file: doc.path, line, column, unitId: null, fragment: clip(fragment) }
    },
    emit(rule, evidence, key, extra) {
      findings.push(makeFinding({ rule, evidence, key, components: extra?.components, vars: extra?.vars, langVars: extra?.langVars, severity: extra?.severity }))
    },
    phrase(rule, name, vars) {
      const pick = (l: Lang) => {
        const v = rule.params[`${l}.${name}`]
        return renderTemplate(typeof v === 'string' ? v : name, vars)
      }
      return { es: pick('es'), en: pick('en') }
    },
  }
}

export function dedupeByUnit(refs: readonly EvidenceRef[]): EvidenceRef[] {
  const seen = new Set<number>()
  return refs.filter((r) => (seen.has(r.unit) ? false : (seen.add(r.unit), true)))
}

export const MAX_EVIDENCE = 50

export const unitPairKey = (a: number, b: number): string => (a < b ? `${a}|${b}` : `${b}|${a}`)
