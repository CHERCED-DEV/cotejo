import { analyze, type AnalyzeInput, type CotejoReport, type Finding } from 'cotejo-core'

export function run(text: string, input: Partial<AnalyzeInput> = {}): CotejoReport {
  return analyze({ text, path: 'spec.md', ...input })
}

export function only(report: CotejoReport, rule: string): Finding[] {
  return report.findings.filter((f) => f.rule === rule)
}

export function rules(report: CotejoReport): string[] {
  return [...new Set(report.findings.map((f) => f.rule))].sort()
}

export function reqs(lines: readonly string[], prefix = 'FR'): string {
  return ['# Spec', '', '## Requisitos funcionales', '', ...lines.map((l, i) => `- **${prefix}-${String(i + 1).padStart(4, '0')}**: ${l}`), ''].join('\n')
}
