import { canonicalJson, round3 } from './canonical.js'
import { DEFAULT_RULES } from './default-rules.js'
import { countBySeverity, finalizeFindings } from './findings.js'
import { ingest, type DocModel } from './ingest.js'
import { detectProfile } from './profiles.js'
import { runRules } from './rules/index.js'
import { sha256Hex } from './sha256.js'
import { detectLang } from './text.js'
import type { AnalyzeInput, AnalyzeOptions, CotejoReport, Finding, Lang, Layer, ModelRef, Profile, RuleSet } from './types.js'
import { CORE_VERSION } from './version.js'

const now = (): number => {
  const perf = (globalThis as { performance?: { now(): number } }).performance
  return perf ? perf.now() : 0
}

const ruleSetHashes = new WeakMap<RuleSet, string>()

export function ruleSetHash(rules: RuleSet): string {
  let h = ruleSetHashes.get(rules)
  if (!h) {
    h = sha256Hex(canonicalJson(rules))
    ruleSetHashes.set(rules, h)
  }
  return h
}

export function configHash(rules: RuleSet, profile: Profile | null, lang: Lang): string {
  return sha256Hex(canonicalJson({ rules: ruleSetHash(rules), profile, lang }))
}

export type Analysis = { report: CotejoReport; doc: DocModel }

export function analyzeDocument(input: AnalyzeInput, options?: AnalyzeOptions): Analysis {
  const t0 = now()
  const rules = options?.rules ?? DEFAULT_RULES
  const text = input.text
  const path = input.path ?? 'spec.md'
  const lang = input.lang ?? detectLang(text)
  const other: Lang = lang === 'es' ? 'en' : 'es'
  const doc = ingest(text, path, [rules.dictionaries[lang], rules.dictionaries[other]])
  const profile = input.profile ?? detectProfile(doc)
  const raw = runRules(doc, rules, lang, profile)
  const baseline = new Set(options?.baseline ?? [])
  const findings = finalizeFindings(raw.filter((f) => !baseline.has(f.fingerprint)))
  const report: CotejoReport = {
    schemaVersion: 1,
    tool: { name: 'cotejo', version: CORE_VERSION },
    profile,
    lang,
    units: doc.units.length,
    findings,
    counts: countBySeverity(findings),
    reproducibility: { configHash: configHash(rules, profile, lang), inputHash: sha256Hex(text), models: [], onnxRuntime: null },
    timingsMs: { C1: round3(now() - t0), C2: null, C3: null, C4: null },
  }
  return { report, doc }
}

export function analyze(input: AnalyzeInput, options?: AnalyzeOptions): CotejoReport {
  return analyzeDocument(input, options).report
}

export function reportHash(report: CotejoReport): string {
  const { timingsMs: _timings, ...rest } = report
  return sha256Hex(canonicalJson(rest))
}

export type MergeExtras = {
  findings?: readonly Finding[]
  models?: ReadonlyArray<{ id: string; sha256?: string | null; revision?: string | null }>
  onnxRuntime?: string | null
  timingsMs?: Partial<Record<Layer, number | null>>
  baseline?: readonly string[]
}

export function mergeFindings(report: CotejoReport, extras: MergeExtras): CotejoReport {
  const baseline = new Set(extras.baseline ?? [])
  const all = [...report.findings, ...(extras.findings ?? []).filter((f) => !baseline.has(f.fingerprint))]
  const findings = finalizeFindings(all)
  const models: ModelRef[] = [...report.reproducibility.models, ...(extras.models ?? []).map((m) => ({ id: m.id, sha256: m.sha256 ?? null, revision: m.revision ?? null }))]
  const uniqueModels = [...new Map(models.map((m) => [m.id, m])).values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const timings = { ...report.timingsMs }
  for (const [k, v] of Object.entries(extras.timingsMs ?? {}) as Array<[Layer, number | null]>) timings[k] = v === null ? null : round3(v)
  return {
    ...report,
    findings,
    counts: countBySeverity(findings),
    reproducibility: {
      ...report.reproducibility,
      models: uniqueModels,
      onnxRuntime: extras.onnxRuntime !== undefined ? extras.onnxRuntime : report.reproducibility.onnxRuntime,
    },
    timingsMs: timings,
  }
}
