import type { CotejoReport, Finding } from 'cotejo-core'

export type Truth = {
  seed: number
  exact_dup: Array<[string, string]>
  near_dup: Array<[string, string]>
  contradiction: Array<{ a: string; b: string; type: 'polaridad' | 'numerica' | 'semantica' }>
  broken_ref: Array<{ id: string; ref: string }>
  dup_id: string[]
  undefined_acronym: Array<{ id: string; acronym: string }>
  vague: Array<{ id: string; cue: string }>
  no_unit: string[]
  unused_glossary: string[]
}

export type Score = { tp: number; fp: number; fn: number; precision: number | null; recall: number | null; f1: number | null; outsideTruth?: number }

const r3 = (n: number) => Math.round(n * 1000) / 1000

export function score(tp: number, fp: number, fn: number, outsideTruth?: number): Score {
  const precision = tp + fp > 0 ? r3(tp / (tp + fp)) : null
  const recall = tp + fn > 0 ? r3(tp / (tp + fn)) : null
  const f1 = precision !== null && recall !== null && precision + recall > 0 ? r3((2 * precision * recall) / (precision + recall)) : null
  return { tp, fp, fn, precision, recall, f1, ...(outsideTruth !== undefined ? { outsideTruth } : {}) }
}

const pairKey = (a: string, b: string) => [a, b].sort().join('|')
const REQ = /^N?FR-\d+$/

function compare(predicted: Set<string>, truth: Set<string>, outsideTruth?: number): Score {
  let tp = 0
  for (const k of predicted) if (truth.has(k)) tp++
  return score(tp, predicted.size - tp, truth.size - tp, outsideTruth)
}

function byRule(report: CotejoReport, ...rules: string[]): Finding[] {
  return report.findings.filter((f) => rules.includes(f.rule))
}

function evidencePairs(f: Finding, filter: (id: string) => boolean = (id) => REQ.test(id)): string[] {
  const ids = [...new Set(f.evidence.map((e) => e.unitId).filter((x): x is string => x !== null && filter(x)))]
  const out: string[] = []
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) out.push(pairKey(ids[i] as string, ids[j] as string))
  return out
}

export const DETECTORS = [
  'id_duplicado',
  'referencia_rota',
  'duplicado_exacto',
  'termino_vago',
  'acronimo_sin_definir',
  'glosario_sin_uso',
  'contradiccion_numerica',
  'polaridad_opuesta',
  'casi_exacto_shingles',
] as const
export type Detector = (typeof DETECTORS)[number]

export function evaluate(report: CotejoReport, truth: Truth): Record<Detector, Score> {
  const out = {} as Record<Detector, Score>

  out.id_duplicado = compare(new Set(byRule(report, 'ids.duplicate').map((f) => String(f.components.id))), new Set(truth.dup_id))

  const broken = byRule(report, 'references.unknown-id', 'references.broken-anchor')
  out.referencia_rota = compare(new Set(broken.map((f) => `${f.evidence[0]?.unitId}|${f.components.ref}`)), new Set(truth.broken_ref.map((x) => `${x.id}|${x.ref}`)))

  const exact = new Set<string>()
  let exactOutside = 0
  for (const f of byRule(report, 'duplicates.exact')) {
    const pairs = evidencePairs(f)
    if (pairs.length === 0) exactOutside++
    for (const p of pairs) exact.add(p)
  }
  out.duplicado_exacto = compare(exact, new Set(truth.exact_dup.map(([a, b]) => pairKey(a, b))), exactOutside)

  const vagueIds = new Set<string>()
  let vagueOutside = 0
  for (const f of report.findings.filter((x) => x.rule.startsWith('language.'))) {
    const id = f.evidence[0]?.unitId
    if (id) vagueIds.add(id)
    else vagueOutside++
  }
  out.termino_vago = compare(vagueIds, new Set(truth.vague.map((x) => x.id)), vagueOutside)

  const acr = new Set<string>()
  let acrOutside = 0
  for (const f of byRule(report, 'glossary.undefined-acronym')) {
    for (const e of f.evidence) {
      if (e.unitId) acr.add(`${e.unitId}|${f.components.acronym}`)
      else acrOutside++
    }
  }
  out.acronimo_sin_definir = compare(acr, new Set(truth.undefined_acronym.map((x) => `${x.id}|${x.acronym}`)), acrOutside)

  out.glosario_sin_uso = compare(new Set(byRule(report, 'glossary.unused-term').map((f) => String(f.components.term))), new Set(truth.unused_glossary))

  const anyContra = new Set(truth.contradiction.map((c) => pairKey(c.a, c.b)))
  for (const [detector, rule, type] of [
    ['contradiccion_numerica', 'conflict.value', 'numerica'],
    ['polaridad_opuesta', 'conflict.polarity', 'polaridad'],
  ] as const) {
    const got = new Set<string>()
    for (const f of byRule(report, rule)) {
      if (rule === 'conflict.polarity') {
        const neg = new Set(String(f.components.negatedUnits ?? '').split(',').filter(Boolean))
        const ids = [...new Set(f.evidence.map((e) => e.unitId).filter((x): x is string => x !== null))]
        for (const a of ids) for (const b of ids) if (neg.has(a) && !neg.has(b)) got.add(pairKey(a, b))
      } else for (const p of evidencePairs(f, () => true)) got.add(p)
    }
    const want = new Set(truth.contradiction.filter((c) => c.type === type).map((c) => pairKey(c.a, c.b)))
    let tp = 0
    for (const k of got) if (anyContra.has(k)) tp++
    let fn = 0
    for (const k of want) if (!got.has(k)) fn++
    out[detector] = score(tp, got.size - tp, fn)
  }

  const nearTruth = new Set([...truth.near_dup, ...truth.exact_dup].map(([a, b]) => pairKey(a, b)))
  const near = new Set<string>()
  for (const f of byRule(report, 'duplicates.near-exact')) for (const p of evidencePairs(f, () => true)) near.add(p)
  out.casi_exacto_shingles = compare(near, new Set([...nearTruth].filter((k) => truth.near_dup.some(([a, b]) => pairKey(a, b) === k))))
  return out
}

export function sumScores(scores: readonly Score[]): Score {
  const tp = scores.reduce((a, s) => a + s.tp, 0)
  const fp = scores.reduce((a, s) => a + s.fp, 0)
  const fn = scores.reduce((a, s) => a + s.fn, 0)
  const outside = scores.some((s) => s.outsideTruth !== undefined) ? scores.reduce((a, s) => a + (s.outsideTruth ?? 0), 0) : undefined
  return score(tp, fp, fn, outside)
}
