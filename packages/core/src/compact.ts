import { t } from './i18n.js'
import type { CotejoReport, Finding, Lang } from './types.js'

const LETTER = { error: 'E', warning: 'W', note: 'N' } as const

function clip(s: string, max: number): string {
  const x = s.replace(/\s+/g, ' ').trim()
  return x.length <= max ? x : `${x.slice(0, max - 1)}…`
}

function quote(f: Finding): string {
  const c = f.components
  const pick = c.term ?? c.acronym ?? c.ref ?? c.values ?? c.marker ?? c.section ?? c.number ?? c.id
  if (pick !== undefined) return `«${clip(String(pick), 60)}»`
  const frag = f.evidence[0]?.fragment ?? ''
  return frag ? `«${clip(frag, 60)}»` : ''
}

function locations(f: Finding, max = 3): string {
  const locs = f.evidence.slice(0, max).map((e) => `L${e.line}${e.unitId ? ` ${e.unitId}` : ''}`)
  const extra = f.evidence.length - max
  return `${locs.join(', ')}${extra > 0 ? ` +${extra}` : ''}`
}

export function compactSummary(report: CotejoReport, lang: Lang): string {
  const file = report.findings.find((f) => f.evidence[0])?.evidence[0]?.file ?? 'spec.md'
  const lines: string[] = []
  lines.push(
    t(lang, 'compactHeader', {
      version: report.tool.version,
      file,
      profile: report.profile ?? t(lang, 'compactNoProfile'),
      lang: report.lang,
      units: report.units,
      e: report.counts.error,
      w: report.counts.warning,
      n: report.counts.note,
    }),
  )
  const notes = new Map<string, Finding[]>()
  for (const f of report.findings) {
    if (f.severity === 'note') {
      notes.set(f.rule, [...(notes.get(f.rule) ?? []), f])
      continue
    }
    lines.push(`${LETTER[f.severity]} ${f.id} ${f.rule} ${locations(f)} ${quote(f)}`.trimEnd())
  }
  if (notes.size > 0) {
    lines.push(`# ${t(lang, 'compactNotes')}`)
    for (const [rule, fs] of [...notes.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
      const lineRefs = fs.slice(0, 5).map((f) => `L${f.evidence[0]?.line ?? 0}`)
      const more = fs.length - lineRefs.length
      lines.push(`N ${rule} ×${fs.length}: ${lineRefs.join(', ')}${more > 0 ? ` +${more}` : ''}`)
    }
  }
  return `${lines.join('\n')}\n`
}
