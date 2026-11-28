import type { IdMention, Unit } from '../ingest.js'
import { MAX_EVIDENCE, type RuleContext } from './context.js'

const prefixOf = (id: string) => /^[A-Z]+/.exec(id)?.[0] ?? id
const numberOf = (id: string) => /(\d+)(?:\.\d+)?$/.exec(id)?.[1] ?? ''

export function dominantFamilies(defs: Iterable<string>): Map<string, number> {
  const byPrefix = new Map<string, number[]>()
  for (const id of defs) {
    const n = Number(numberOf(id))
    if (!Number.isFinite(n)) continue
    const p = prefixOf(id)
    const list = byPrefix.get(p)
    if (list) list.push(n)
    else byPrefix.set(p, [n])
  }
  const out = new Map<string, number>()
  for (const [p, nums] of byPrefix) {
    const fam = new Map<number, number>()
    for (const n of nums) fam.set(Math.floor(n / 100), (fam.get(Math.floor(n / 100)) ?? 0) + 1)
    let best = -1
    let bestCount = 0
    for (const [f, c] of fam) if (c > bestCount) [best, bestCount] = [f, c]
    if (best > 0 && bestCount / nums.length >= 0.9) out.set(p, best)
  }
  return out
}

export function isExternalMention(m: IdMention, families: ReadonlyMap<string, number>): boolean {
  const fam = families.get(m.prefix)
  return fam !== undefined && Math.floor(m.number / 100) !== fam
}

export function idRules(ctx: RuleContext): void {
  const { doc } = ctx
  const dup = ctx.rule('ids.duplicate')
  if (dup) {
    for (const [id, units] of doc.idDefs) {
      if (units.length < 2) continue
      const ev = units.slice(0, MAX_EVIDENCE).map((u) => ctx.evidence({ unit: u }))
      ctx.emit(dup, ev, [id], { components: { id, definitions: units.length } })
    }
  }

  const format = ctx.rule('ids.format')
  if (format) {
    const widths = new Map<string, Map<number, string[]>>()
    for (const id of doc.idDefs.keys()) {
      const p = prefixOf(id)
      const digits = numberOf(id)
      if (!digits) continue
      const byWidth = widths.get(p) ?? new Map<number, string[]>()
      byWidth.set(digits.length, [...(byWidth.get(digits.length) ?? []), id])
      widths.set(p, byWidth)
    }
    for (const [p, byWidth] of widths) {
      if (byWidth.size < 2) continue
      const padded = [...byWidth.values()].flat().some((id) => numberOf(id).startsWith('0'))
      if (!padded) continue
      const sorted = [...byWidth.entries()].sort((a, b) => b[1].length - a[1].length || a[0] - b[0])
      const [mainWidth] = sorted[0] as [number, string[]]
      for (const [width, ids] of sorted.slice(1)) {
        for (const id of ids) {
          const u = doc.idDefs.get(id)?.[0]
          if (u === undefined) continue
          ctx.emit(format, [ctx.evidence({ unit: u })], [id], { components: { id, prefix: p, digits: width, expectedDigits: mainWidth } })
        }
      }
    }
  }

  const reqNoCrit = ctx.rule('ids.requirement-without-criterion')
  const critNoReq = ctx.rule('ids.criterion-without-requirement')
  if ((reqNoCrit || critNoReq) && ctx.profile !== 'breve') {
    const requirementIds = new Set<string>()
    for (const [id, units] of doc.idDefs) if (units.some((u) => (doc.units[u] as Unit).kind === 'requirement')) requirementIds.add(id)
    const criteria = doc.units.filter((u) => u.kind === 'criterion')
    const refsByUnit = new Map<number, Set<string>>()
    for (const m of doc.mentions) {
      if (!requirementIds.has(m.id)) continue
      const set = refsByUnit.get(m.unit) ?? new Set<string>()
      set.add(m.id)
      refsByUnit.set(m.unit, set)
    }
    const linked = criteria.some((c) => (refsByUnit.get(c.index)?.size ?? 0) > 0)
    if (linked) {
      const covered = new Set<string>()
      for (const c of criteria) for (const id of refsByUnit.get(c.index) ?? []) covered.add(id)
      if (reqNoCrit) {
        for (const id of requirementIds) {
          if (covered.has(id)) continue
          const u = doc.idDefs.get(id)?.[0] as number
          ctx.emit(reqNoCrit, [ctx.evidence({ unit: u })], [id], { components: { id } })
        }
      }
      if (critNoReq) {
        for (const c of criteria) {
          if ((refsByUnit.get(c.index)?.size ?? 0) > 0) continue
          if (c.parent !== null && (doc.units[c.parent] as Unit).kind === 'criterion') continue
          ctx.emit(critNoReq, [ctx.evidence({ unit: c.index })], [c.key], { components: { criterion: c.label ?? c.key } })
        }
      }
    }
  }
}
