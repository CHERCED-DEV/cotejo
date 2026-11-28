import { SEVERITY_RANK } from './findings.js'
import type { CotejoReport, Finding, Severity } from './types.js'

export type SarifLocation = {
  physicalLocation: {
    artifactLocation: { uri: string }
    region: { startLine: number; startColumn: number; snippet?: { text: string } }
  }
  message?: { text: string }
}

export type SarifResult = {
  ruleId: string
  ruleIndex: number
  level: Severity
  message: { text: string }
  locations: SarifLocation[]
  relatedLocations?: Array<SarifLocation & { id: number }>
  partialFingerprints: Record<string, string>
  properties: { findingId: string; family: string; layers: string[]; score: number; components: Record<string, number | string> }
}

export type SarifRule = {
  id: string
  name: string
  shortDescription: { text: string }
  defaultConfiguration: { level: Severity }
  properties: { family: string; layers: string[] }
}

export type SarifLog = {
  $schema: string
  version: '2.1.0'
  runs: Array<{
    tool: { driver: { name: 'cotejo'; version: string; semanticVersion: string; informationUri: string; rules: SarifRule[] } }
    results: SarifResult[]
    columnKind: 'utf16CodeUnits'
    properties: { schemaVersion: number; profile: string | null; lang: string; totalFindings: number; totalResults: number; omittedResults: number; inputHash: string; configHash: string }
  }>
}

const PEER_FAMILIES = new Set(['value-conflict', 'polarity-conflict', 'duplicates'])
const SARIF_SCHEMA = 'https://json.schemastore.org/sarif-2.1.0.json'

function toLocation(e: Finding['evidence'][number]): SarifLocation {
  return {
    physicalLocation: {
      artifactLocation: { uri: e.file.replace(/\\/g, '/') },
      region: { startLine: Math.max(1, e.line), startColumn: Math.max(1, e.column), snippet: { text: e.fragment } },
    },
  }
}

export function toSarif(report: CotejoReport, options?: { max?: number }): SarifLog {
  const max = Math.max(0, Math.floor(options?.max ?? 1000))
  const lang = report.lang
  const rulesById = new Map<string, SarifRule>()
  const all: SarifResult[] = []
  const sorted = [...report.findings].sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || b.score - a.score || (a.id < b.id ? -1 : 1))
  for (const f of sorted) {
    if (!rulesById.has(f.rule)) {
      rulesById.set(f.rule, {
        id: f.rule,
        name: f.rule.replace(/[^a-zA-Z0-9]+(.)?/g, (_m, c: string | undefined) => (c ? c.toUpperCase() : '')),
        shortDescription: { text: f.rule },
        defaultConfiguration: { level: f.severity },
        properties: { family: f.family, layers: f.layers },
      })
    }
    const ruleIndex = [...rulesById.keys()].indexOf(f.rule)
    const evidence = f.evidence.length > 0 ? f.evidence : [{ file: 'spec.md', line: 1, column: 1, unitId: null, fragment: '' }]
    const primaries = PEER_FAMILIES.has(f.family) ? evidence : evidence.slice(0, 1)
    primaries.forEach((e, i) => {
      const related = evidence.filter((x) => x !== e).slice(0, 20)
      all.push({
        ruleId: f.rule,
        ruleIndex,
        level: f.severity,
        message: { text: `${f.id}: ${f.why[lang]}` },
        locations: [toLocation(e)],
        ...(related.length > 0 ? { relatedLocations: related.map((r, k) => ({ ...toLocation(r), id: k + 1, message: { text: r.unitId ?? `L${r.line}` } })) } : {}),
        partialFingerprints: { 'cotejo/v1': primaries.length > 1 ? `${f.fingerprint}:${i}` : f.fingerprint },
        properties: { findingId: f.id, family: f.family, layers: f.layers, score: f.score, components: f.components },
      })
    })
  }
  const results = all.slice(0, max)
  return {
    $schema: SARIF_SCHEMA,
    version: '2.1.0',
    runs: [
      {
        tool: { driver: { name: 'cotejo', version: report.tool.version, semanticVersion: report.tool.version, informationUri: 'https://github.com/CHERCED-DEV/cotejo', rules: [...rulesById.values()] } },
        results,
        columnKind: 'utf16CodeUnits',
        properties: {
          schemaVersion: report.schemaVersion,
          profile: report.profile,
          lang: report.lang,
          totalFindings: report.findings.length,
          totalResults: all.length,
          omittedResults: all.length - results.length,
          inputHash: report.reproducibility.inputHash,
          configHash: report.reproducibility.configHash,
        },
      },
    ],
  }
}
