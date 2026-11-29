import { FAMILY_LABEL, SEVERITY_LABEL, t } from './i18n.js'
import type { CotejoReport, Family, Lang, ModelRef, Severity } from './types.js'

const cell = (s: string | number) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ')
const SEVERITIES: Severity[] = ['error', 'warning', 'note']

function modelPin(m: ModelRef, lang: Lang): string {
  const parts = [m.sha256 ? `\`${m.sha256.slice(0, 12)}\`` : null, m.revision ? `${t(lang, 'revision')} \`${m.revision.slice(0, 12)}\`` : null].filter((p): p is string => p !== null)
  return parts.length > 0 ? parts.join(', ') : t(lang, 'noModelPin')
}

function fileOf(report: CotejoReport): string | null {
  return report.findings.find((f) => f.evidence[0])?.evidence[0]?.file ?? null
}

export function toMarkdown(report: CotejoReport, lang: Lang): string {
  const file = fileOf(report)
  const out: string[] = []
  out.push(`# ${file ? t(lang, 'title', { file }) : t(lang, 'titleNoFile')}`, '')
  out.push(`- ${t(lang, 'tool')}: cotejo ${report.tool.version} · ${t(lang, 'schema')} ${report.schemaVersion}`)
  out.push(`- ${t(lang, 'profile')}: ${report.profile ?? t(lang, 'noProfile')}`)
  out.push(`- ${t(lang, 'lang')}: ${report.lang} · ${t(lang, 'units')}: ${report.units}`)
  out.push(`- ${t(lang, 'input')}: \`${report.reproducibility.inputHash}\` · ${t(lang, 'config')}: \`${report.reproducibility.configHash}\``)
  const models = report.reproducibility.models
  out.push(`- ${t(lang, 'models')}: ${models.length === 0 ? t(lang, 'noModels') : models.map((m) => `${m.id} (${modelPin(m, lang)})`).join(', ')}${report.reproducibility.onnxRuntime ? ` · ONNX Runtime ${report.reproducibility.onnxRuntime}` : ''}`)
  const timings = Object.entries(report.timingsMs)
    .filter(([, v]) => v !== null)
    .map(([k, v]) => `${k} ${v} ms`)
    .join(' · ')
  out.push(`- ${t(lang, 'timings')}: ${timings || '—'}`, '')

  out.push(`## ${t(lang, 'summary')}`, '')
  out.push(`| ${t(lang, 'family')} | ${SEVERITIES.map((s) => SEVERITY_LABEL[lang][s]).join(' | ')} |`)
  out.push(`|---|${SEVERITIES.map(() => '---:').join('|')}|`)
  const families = [...new Set(report.findings.map((f) => f.family))].sort() as Family[]
  for (const fam of families) {
    const counts = SEVERITIES.map((s) => report.findings.filter((f) => f.family === fam && f.severity === s).length)
    out.push(`| ${cell(FAMILY_LABEL[lang][fam])} | ${counts.join(' | ')} |`)
  }
  out.push(`| **${t(lang, 'findings')}** | ${SEVERITIES.map((s) => `**${report.counts[s]}**`).join(' | ')} |`, '')

  out.push(`## ${t(lang, 'findings')}`, '')
  if (report.findings.length === 0) out.push(t(lang, 'noFindings'), '')
  for (const f of report.findings) {
    out.push(`### ${f.id} · ${SEVERITY_LABEL[lang][f.severity]} · \`${f.rule}\``, '')
    out.push(`**${t(lang, 'why')}:** ${f.why[lang]}`, '')
    const comps = Object.entries(f.components)
      .map(([k, v]) => `${k}=${v}`)
      .join(', ')
    out.push(`**${t(lang, 'score')}:** ${f.score} (${comps}) · ${f.layers.join('+')}`, '')
    out.push(`**${t(lang, 'evidence')}:**`, '')
    const shown = f.evidence.slice(0, 10)
    for (const e of shown) out.push(`- \`${e.file}:${e.line}:${e.column}\`${e.unitId ? ` ${e.unitId}` : ''}: «${e.fragment}»`)
    if (f.evidence.length > shown.length) out.push(`- ${t(lang, 'more', { n: f.evidence.length - shown.length })}`)
    out.push('', `**${t(lang, 'refute')}:** ${f.howToRefute[lang]}`, '')
    out.push(`${t(lang, 'fingerprint')}: \`${f.fingerprint}\``, '')
  }
  return `${out.join('\n').trimEnd()}\n`
}
