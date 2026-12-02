import { canonicalJson, round3 } from './canonical.js'
import { sha256Hex } from './sha256.js'
import type { Evidence, Family, Finding, Lang, Layer, RuleDefinition, Severity } from './types.js'

export const SEVERITY_RANK: Record<Severity, number> = { error: 0, warning: 1, note: 2 }

export function renderTemplate(template: string, vars: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (whole, name: string) => {
    const v = vars[name]
    return v === undefined ? whole : String(v)
  })
}

export function fingerprintOf(rule: string, parts: readonly unknown[]): string {
  return sha256Hex(canonicalJson([rule, ...parts]))
}

export type FindingSpec = {
  rule: RuleDefinition
  evidence: Evidence[]
  components?: Record<string, number | string>
  vars?: Record<string, string | number>
  langVars?: Partial<Record<Lang, Record<string, string | number>>>
  key: readonly unknown[]
  layers?: Layer[]
  severity?: Severity
  score?: number
  family?: Family
}

export function makeFinding(spec: FindingSpec): Finding {
  const { rule } = spec
  const score = round3(spec.score ?? (rule.kind === 'fact' ? 1 : rule.weight))
  const components: Record<string, number | string> = { basis: rule.kind, ...(rule.kind === 'signal' ? { weight: rule.weight } : {}), ...(spec.components ?? {}) }
  for (const [k, v] of Object.entries(components)) if (typeof v === 'number') components[k] = round3(v)
  const base = { ...components, ...(spec.vars ?? {}) }
  const vars = (lang: Lang) => ({ ...base, ...(spec.langVars?.[lang] ?? {}) })
  const why = { es: renderTemplate(rule.why.es, vars('es')), en: renderTemplate(rule.why.en, vars('en')) } as Record<Lang, string>
  const howToRefute = { es: renderTemplate(rule.howToRefute.es, vars('es')), en: renderTemplate(rule.howToRefute.en, vars('en')) } as Record<Lang, string>
  return {
    id: '',
    rule: rule.id,
    family: spec.family ?? rule.family,
    layers: spec.layers ?? ['C1'],
    severity: spec.severity ?? rule.severity,
    score,
    components,
    evidence: spec.evidence,
    why,
    howToRefute,
    fingerprint: fingerprintOf(rule.id, spec.key),
  }
}

export function compareFindings(a: Finding, b: Finding): number {
  const s = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]
  if (s !== 0) return s
  const ea = a.evidence[0]
  const eb = b.evidence[0]
  const fa = ea?.file ?? ''
  const fb = eb?.file ?? ''
  if (fa !== fb) return fa < fb ? -1 : 1
  const la = ea?.line ?? 0
  const lb = eb?.line ?? 0
  if (la !== lb) return la - lb
  const ca = ea?.column ?? 0
  const cb = eb?.column ?? 0
  if (ca !== cb) return ca - cb
  if (a.rule !== b.rule) return a.rule < b.rule ? -1 : 1
  return a.fingerprint < b.fingerprint ? -1 : a.fingerprint > b.fingerprint ? 1 : 0
}

export function finalizeFindings(findings: readonly Finding[]): Finding[] {
  const seen = new Set<string>()
  const unique: Finding[] = []
  for (const f of findings) {
    const k = `${f.rule}\u0000${f.fingerprint}`
    if (seen.has(k)) continue
    seen.add(k)
    unique.push(f)
  }
  unique.sort(compareFindings)
  return unique.map((f, i) => ({ ...f, id: `CT-${String(i + 1).padStart(4, '0')}` }))
}

export function countBySeverity(findings: readonly Finding[]): Record<Severity, number> {
  const counts: Record<Severity, number> = { error: 0, warning: 0, note: 0 }
  for (const f of findings) counts[f.severity]++
  return counts
}
