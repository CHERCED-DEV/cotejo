import type { Unit } from '../ingest.js'
import type { RuleContext } from './context.js'

const REQ = /^R-\d{1,3}$/
const CRIT = /^C-\d{1,3}$/

export function coverageRules(ctx: RuleContext): void {
  if (ctx.profile !== 'breve') return
  const { doc } = ctx
  const unknownReq = ctx.rule('coverage.unknown-requirement')
  const critNoReq = ctx.rule('coverage.criterion-without-requirement')
  const reqNoCrit = ctx.rule('coverage.requirement-without-criterion')
  const requirements = new Map<string, number>()
  for (const [id, units] of doc.idDefs) if (REQ.test(id)) requirements.set(id, units[0] as number)
  const criteria = doc.units.filter((u: Unit) => u.label !== null && CRIT.test(u.label))
  const covered = new Set<string>()
  for (const c of criteria) {
    const refs = doc.mentions.filter((m) => m.unit === c.index && m.prefix === 'R' && REQ.test(m.id))
    if (refs.length === 0) {
      if (critNoReq) ctx.emit(critNoReq, [ctx.evidence({ unit: c.index })], [c.label], { components: { criterion: c.label ?? '' } })
      continue
    }
    for (const r of refs) {
      if (requirements.has(r.id)) {
        covered.add(r.id)
        continue
      }
      if (unknownReq) ctx.emit(unknownReq, [ctx.evidence({ unit: c.index, offset: r.offset })], [c.label, r.id], { components: { criterion: c.label ?? '', ref: r.id } })
    }
  }
  if (reqNoCrit) {
    for (const [id, unit] of requirements) {
      if (covered.has(id)) continue
      ctx.emit(reqNoCrit, [ctx.evidence({ unit })], [id], { components: { id } })
    }
  }
}
