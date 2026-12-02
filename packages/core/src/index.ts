export type {
  AnalyzeInput,
  AnalyzeOptions,
  CotejoReport,
  Dictionary,
  Evidence,
  Family,
  Finding,
  Lang,
  Layer,
  ModelRef,
  Profile,
  RuleDefinition,
  RuleParam,
  RuleSet,
  SectionKey,
  Severity,
  UnitDefinition,
} from './types.js'
export type { SarifLog, SarifResult, SarifRule, SarifLocation } from './sarif.js'

export { analyze, analyzeDocument, reportHash, mergeFindings, configHash, ruleSetHash } from './report.js'
export type { Analysis, MergeExtras } from './report.js'
export { toSarif } from './sarif.js'
export { toMarkdown } from './markdown.js'
export { compactSummary } from './compact.js'
export { DEFAULT_RULES } from './default-rules.js'
export { CORE_VERSION } from './version.js'

export { makeFinding, fingerprintOf, compareFindings } from './findings.js'
export type { FindingSpec } from './findings.js'
export { ingest, positionAt, unitBody } from './ingest.js'
export type { DocModel, Unit, UnitKind, UnitSource, Section, GlossaryEntry, TableInfo, TableCell, CodeBlockInfo } from './ingest.js'
export { detectProfile } from './profiles.js'
export { fold, tokenize, normalizeForCompare, estimateTokens, detectLang, parseNumber } from './text.js'
export { sha256Hex } from './sha256.js'
export { canonicalJson } from './canonical.js'
export { ruleSetFromData, extendRuleSet } from './rules-data.js'
export type { RawRuleSet, RuleSetPatch } from './rules-data.js'
export { listFileLinks, fileLinkFindings } from './links.js'
export type { FileLink } from './links.js'
