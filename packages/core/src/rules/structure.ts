import { satisfied, sectionKeys } from '../profiles.js'
import type { Unit } from '../ingest.js'
import { fold } from '../text.js'
import type { RuleContext } from './context.js'
import { hasRealExcludes } from './craft.js'

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function structureRules(ctx: RuleContext): void {
  const { doc, profile } = ctx
  const title = doc.sections.find((s) => s.depth === 1)
  const titleLine = title?.line ?? 1
  const titleText = title?.title ?? doc.path

  const missing = ctx.rule('structure.missing-section')
  if (missing && profile) {
    const keys = sectionKeys(doc)
    if (title) keys.add('title')
    const required = ctx.param(missing, `${profile}.required`, [] as readonly string[])
    const recommended = ctx.param(missing, `${profile}.recommended`, [] as readonly string[])
    for (const [list, severity] of [
      [required, missing.severity],
      [recommended, 'note'],
    ] as const) {
      for (const req of list) {
        if (satisfied(keys, req)) continue
        const section = req.split('|')[0] as string
        const alias = ctx.dict.sections[section as keyof typeof ctx.dict.sections]?.[0] ?? section
        ctx.emit(missing, [ctx.docEvidence(titleLine, 1, titleText)], [profile, req], {
          components: { section: alias, profile, requirement: severity === 'note' ? 'recommended' : 'required' },
          severity,
        })
      }
    }
  }

  const empty = ctx.rule('structure.empty-section')
  const emptyExcludes = ctx.rule('structure.empty-excludes')
  const excludesRequired = ctx.rule('structure.excludes-required')
  const excludesHandled = excludesRequired !== null && !hasRealExcludes(doc, ctx.dicts)
  for (const s of doc.sections) {
    if (s.units.length > 0 || s.codeBlocks > 0 || s.children.length > 0) continue
    if (s.key === 'outOfScope' && emptyExcludes) {
      ctx.emit(emptyExcludes, [ctx.docEvidence(s.line, s.column, s.title)], [s.title], { components: { section: s.title } })
      continue
    }
    if (s.key === 'outOfScope' && excludesHandled) continue
    if (empty) ctx.emit(empty, [ctx.docEvidence(s.line, s.column, s.title)], [s.title, s.depth], { components: { section: s.title } })
  }

  const clar = ctx.rule('structure.needs-clarification')
  if (clar) {
    const markers = ctx.dicts.flatMap((d) => d.clarificationMarkers).map((m) => escapeRe(fold(m)).replace(/ /g, '\\s+'))
    if (markers.length > 0) {
      const re = new RegExp(`\\[\\s*(?:${markers.join('|')})[^\\]]*\\]?`, 'gu')
      for (const u of doc.units) {
        const f = u.foldedProse
        re.lastIndex = 0
        let m: RegExpExecArray | null
        while ((m = re.exec(f)) !== null) {
          const marker = u.text.slice(m.index, m.index + m[0].length)
          ctx.emit(clar, [ctx.evidence({ unit: u.index, offset: m.index })], [u.key, fold(marker)], { components: { marker } })
        }
      }
    }
  }

  const pending = ctx.rule('structure.pending-marker')
  if (pending) {
    const all = [...new Set(ctx.dicts.flatMap((d) => d.pendingMarkers))]
    const upper = all.filter((m) => m === m.toUpperCase() && /\p{Lu}/u.test(m))
    const lower = all.filter((m) => !upper.includes(m))
    const reUpper = upper.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${upper.map(escapeRe).join('|')})(?![\\p{L}\\p{N}])`, 'gu') : null
    const reLower = lower.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${lower.map((m) => escapeRe(fold(m)).replace(/ /g, '\\s+')).join('|')})(?![\\p{L}\\p{N}])`, 'gu') : null
    const upperNeedles = upper
    const lowerNeedles = lower.map((m) => fold(m).split(/\s+/).sort((a, b) => b.length - a.length)[0] as string)
    for (const u of doc.units) {
      const hits: Array<[number, string]> = []
      if (reUpper && upperNeedles.some((n) => u.prose.includes(n))) for (const m of u.prose.matchAll(reUpper)) hits.push([m.index, m[0]])
      if (reLower && lowerNeedles.some((n) => u.foldedProse.includes(n))) for (const m of u.foldedProse.matchAll(reLower)) hits.push([m.index, u.text.slice(m.index, m.index + m[0].length)])
      const seen = new Set<string>()
      for (const [offset, marker] of hits) {
        const k = fold(marker)
        if (seen.has(k)) continue
        seen.add(k)
        ctx.emit(pending, [ctx.evidence({ unit: u.index, offset })], [u.key, k], { components: { marker } })
      }
    }
  }

  const noDefault = ctx.rule('structure.question-without-default')
  if (noDefault) {
    const markers = ctx.dicts.flatMap((d) => d.defaultMarkers).map((m) => escapeRe(fold(m)).replace(/ /g, '\\s+'))
    const re = new RegExp(`(?<![\\p{L}])(?:${markers.join('|')})(?![\\p{L}])`, 'u')
    const questions = doc.units.filter((u: Unit) => u.kind === 'question' && u.label !== null)
    for (const u of questions) {
      if (re.test(u.foldedText)) continue
      ctx.emit(noDefault, [ctx.evidence({ unit: u.index })], [u.key], { components: { question: u.label ?? '' } })
    }
  }
}

