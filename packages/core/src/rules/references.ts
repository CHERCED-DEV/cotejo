import { anchorKey, type Unit } from '../ingest.js'
import type { RuleContext } from './context.js'
import { dominantFamilies, isExternalMention } from './ids.js'

export function referenceRules(ctx: RuleContext): void {
  const { doc } = ctx
  const unknown = ctx.rule('references.unknown-id')
  if (unknown) {
    const known = new Set(doc.knownPrefixes)
    if (ctx.profile === 'breve') for (const p of ['R', 'C', 'Q']) known.add(p)
    const families = dominantFamilies(doc.idDefs.keys())
    const seen = new Set<string>()
    for (const m of doc.mentions) {
      if (!known.has(m.prefix) || doc.idDefs.has(m.id)) continue
      const u = doc.units[m.unit] as Unit
      if (ctx.profile === 'breve' && m.prefix === 'R' && u.kind === 'criterion') continue
      if (isExternalMention(m, families)) continue
      const k = `${u.key}\u0000${m.id}`
      if (seen.has(k)) continue
      seen.add(k)
      ctx.emit(unknown, [ctx.evidence({ unit: m.unit, offset: m.offset })], [u.key, m.id], { components: { ref: m.id } })
    }
  }

  const anchor = ctx.rule('references.broken-anchor')
  if (anchor) {
    for (const u of doc.units) {
      for (const l of u.links) {
        if (!l.url.startsWith('#') || l.url.length < 2) continue
        if (doc.anchors.has(anchorKey(l.url.slice(1)))) continue
        ctx.emit(anchor, [ctx.evidence({ unit: u.index, offset: l.at })], [u.key, l.url], { components: { ref: l.url } })
      }
    }
  }
}
