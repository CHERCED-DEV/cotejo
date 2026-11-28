import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, isAbsolute, resolve } from 'node:path'
import { analyze, fileLinkFindings, mergeFindings, type CotejoReport, type Lang, type Profile, type RuleSet, type SarifLog, type SarifResult, toSarif } from 'cotejo-core'
import { isInside, realPath, relativeToRoot, resolveInsideRoot } from './paths.js'

export type FileOptions = { root: string; profile?: Profile; lang?: Lang; rules?: RuleSet; baseline?: readonly string[] }

export type FileAnalysis = { path: string; absolute: string; text: string; report: CotejoReport }

function locate(requested: string, root: string, base: string): string {
  if (isAbsolute(requested) || resolve(base) === resolve(root)) return resolveInsideRoot(root, requested, base)
  let fromBase: string | null
  try {
    fromBase = resolveInsideRoot(root, requested, base)
  } catch {
    fromBase = null
  }
  if (fromBase && existsSync(fromBase)) return fromBase
  return resolveInsideRoot(root, requested, root)
}

export function analyzeFile(requested: string, options: FileOptions, base: string = options.root): FileAnalysis {
  const absolute = locate(requested, options.root, base)
  if (!existsSync(absolute) || !statSync(absolute).isFile()) throw new Error(`no existe el archivo: ${requested}`)
  const text = readFileSync(absolute, 'utf8')
  const path = relativeToRoot(options.root, absolute)
  const input = { text, path, ...(options.lang ? { lang: options.lang } : {}), ...(options.profile ? { profile: options.profile } : {}) }
  const report = analyze(input, { ...(options.rules ? { rules: options.rules } : {}), ...(options.baseline ? { baseline: options.baseline } : {}) })
  const rootReal = realPath(resolve(options.root))
  const specDir = dirname(absolute)
  const exists = (target: string) => {
    const t = resolve(specDir, target)
    if (!isInside(rootReal, t)) return true
    return existsSync(t)
  }
  const links = fileLinkFindings(input, exists, options.rules)
  const merged = links.length > 0 ? mergeFindings(report, { findings: links, ...(options.baseline ? { baseline: options.baseline } : {}) }) : report
  return { path, absolute, text, report: merged }
}

const RANK = { error: 0, warning: 1, note: 2 } as const

export function combineSarif(reports: readonly CotejoReport[], max = 1000): SarifLog {
  if (reports.length === 0) return toSarif({ schemaVersion: 1, tool: { name: 'cotejo', version: '0.0.0' }, profile: null, lang: 'es', units: 0, findings: [], counts: { error: 0, warning: 0, note: 0 }, reproducibility: { configHash: '', inputHash: '', models: [], onnxRuntime: null }, timingsMs: { C1: null, C2: null, C3: null, C4: null } }, { max })
  const logs = reports.map((r) => toSarif(r, { max: Number.MAX_SAFE_INTEGER }))
  const first = logs[0] as SarifLog
  const run = first.runs[0] as SarifLog['runs'][number]
  const rules = new Map<string, SarifLog['runs'][number]['tool']['driver']['rules'][number]>()
  for (const l of logs) for (const r of l.runs[0]?.tool.driver.rules ?? []) if (!rules.has(r.id)) rules.set(r.id, r)
  const ruleIds = [...rules.keys()]
  const all: SarifResult[] = logs.flatMap((l) => l.runs[0]?.results ?? []).map((r) => ({ ...r, ruleIndex: ruleIds.indexOf(r.ruleId) }))
  all.sort((a, b) => RANK[a.level] - RANK[b.level] || b.properties.score - a.properties.score || (a.locations[0]?.physicalLocation.artifactLocation.uri ?? '').localeCompare(b.locations[0]?.physicalLocation.artifactLocation.uri ?? '') || (a.locations[0]?.physicalLocation.region.startLine ?? 0) - (b.locations[0]?.physicalLocation.region.startLine ?? 0))
  const results = all.slice(0, Math.max(0, max))
  return {
    ...first,
    runs: [
      {
        ...run,
        tool: { driver: { ...run.tool.driver, rules: [...rules.values()] } },
        results,
        properties: {
          ...run.properties,
          totalFindings: reports.reduce((a, r) => a + r.findings.length, 0),
          totalResults: all.length,
          omittedResults: all.length - results.length,
          inputHash: reports.length === 1 ? run.properties.inputHash : '',
        },
      },
    ],
  }
}
