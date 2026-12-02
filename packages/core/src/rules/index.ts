import type { DocModel } from '../ingest.js'
import type { Finding, Lang, Profile, RuleSet } from '../types.js'
import { createContext } from './context.js'
import { coverageRules } from './coverage.js'
import { craftRules } from './craft.js'
import { duplicateRules } from './duplicates.js'
import { glossaryRules } from './glossary.js'
import { idRules } from './ids.js'
import { languageRules } from './language.js'
import { referenceRules } from './references.js'
import { buildStatements, statementRules } from './statements.js'
import { structureRules } from './structure.js'

export function runRules(doc: DocModel, rules: RuleSet, lang: Lang, profile: Profile | null): Finding[] {
  const ctx = createContext(doc, rules, lang, profile)
  if (profile !== null) structureRules(ctx)
  else {
    const generic = ['structure.needs-clarification', 'structure.pending-marker']
    const only = { ...ctx, rule: (id: string) => (generic.includes(id) ? ctx.rule(id) : null) }
    structureRules(only)
  }
  idRules(ctx)
  referenceRules(ctx)
  glossaryRules(ctx)
  languageRules(ctx)
  const valueConflicts = statementRules(ctx, buildStatements(doc, ctx.lex, lang))
  duplicateRules(ctx, valueConflicts)
  coverageRules(ctx)
  craftRules(ctx)
  return ctx.findings
}
