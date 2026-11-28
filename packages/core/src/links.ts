import { DEFAULT_RULES } from './default-rules.js'
import { makeFinding } from './findings.js'
import { ingest, positionAt, unitBody } from './ingest.js'
import { clip } from './rules/context.js'
import { detectLang } from './text.js'
import type { AnalyzeInput, Finding, Lang, RuleSet } from './types.js'

export type FileLink = { target: string; raw: string; line: number; column: number; unitId: string | null; fragment: string }

const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i

export function listFileLinks(input: AnalyzeInput, rules: RuleSet = DEFAULT_RULES): FileLink[] {
  const lang: Lang = input.lang ?? detectLang(input.text)
  const other: Lang = lang === 'es' ? 'en' : 'es'
  const doc = ingest(input.text, input.path ?? 'spec.md', [rules.dictionaries[lang], rules.dictionaries[other]])
  const out: FileLink[] = []
  for (const u of doc.units) {
    for (const l of u.links) {
      const url = l.url.trim()
      if (!url || url.startsWith('#') || EXTERNAL.test(url)) continue
      let target = url.split('#')[0]?.split('?')[0] ?? ''
      try {
        target = decodeURIComponent(target)
      } catch {
        continue
      }
      if (!target) continue
      const pos = positionAt(u, l.at)
      out.push({ target, raw: url, line: pos.line, column: pos.column, unitId: u.unitId, fragment: clip(unitBody(u)) })
    }
  }
  return out
}

export function fileLinkFindings(input: AnalyzeInput, exists: (target: string) => boolean, rules: RuleSet = DEFAULT_RULES): Finding[] {
  const rule = rules.rules.find((r) => r.id === 'references.missing-file' && r.enabled)
  if (!rule) return []
  const file = input.path ?? 'spec.md'
  const seen = new Set<string>()
  const findings: Finding[] = []
  for (const link of listFileLinks(input, rules)) {
    if (exists(link.target)) continue
    const key = `${link.line}\u0000${link.target}`
    if (seen.has(key)) continue
    seen.add(key)
    findings.push(
      makeFinding({
        rule,
        evidence: [{ file, line: link.line, column: link.column, unitId: link.unitId, fragment: link.fragment }],
        key: [link.unitId ?? '', link.target],
        components: { ref: link.raw },
      }),
    )
  }
  return findings
}
