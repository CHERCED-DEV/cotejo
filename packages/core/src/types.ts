export type Lang = 'es' | 'en'
export type Profile = 'speckit' | 'cherced' | 'breve'
export type Severity = 'error' | 'warning' | 'note'
export type Layer = 'C1' | 'C2' | 'C3' | 'C4'

export type Family =
  | 'structure'
  | 'ids'
  | 'references'
  | 'glossary'
  | 'numbers'
  | 'language'
  | 'duplicates'
  | 'value-conflict'
  | 'polarity-conflict'
  | 'coverage'

export type ModelRef = { id: string; sha256: string | null; revision: string | null }

export type Evidence = { file: string; line: number; column: number; unitId: string | null; fragment: string }

export type Finding = {
  id: string
  rule: string
  family: Family
  layers: Layer[]
  severity: Severity
  score: number
  components: Record<string, number | string>
  evidence: Evidence[]
  why: Record<Lang, string>
  howToRefute: Record<Lang, string>
  fingerprint: string
}

export type CotejoReport = {
  schemaVersion: 1
  tool: { name: 'cotejo'; version: string }
  profile: Profile | null
  lang: Lang
  units: number
  findings: Finding[]
  counts: Record<Severity, number>
  reproducibility: { configHash: string; inputHash: string; models: ModelRef[]; onnxRuntime: string | null }
  timingsMs: Record<Layer, number | null>
}

export type RuleParam = number | string | boolean | readonly string[]

export type RuleDefinition = {
  id: string
  family: Family
  severity: Severity
  kind: 'fact' | 'signal'
  weight: number
  enabled: boolean
  profiles: readonly Profile[] | null
  params: Readonly<Record<string, RuleParam>>
  why: Readonly<Record<Lang, string>>
  howToRefute: Readonly<Record<Lang, string>>
}

export type UnitDefinition = { dimension: string; factor: number }

export type SectionKey =
  | 'title'
  | 'userScenarios'
  | 'stories'
  | 'edgeCases'
  | 'requirements'
  | 'functionalRequirements'
  | 'nonFunctionalRequirements'
  | 'keyEntities'
  | 'successCriteria'
  | 'acceptanceCriteria'
  | 'criteria'
  | 'outOfScope'
  | 'inScope'
  | 'problem'
  | 'questions'
  | 'assumptions'
  | 'whatItDoes'
  | 'glossary'
  | 'acronyms'

export type Dictionary = {
  vague: readonly string[]
  subjective: readonly string[]
  loopholes: readonly string[]
  superlatives: readonly string[]
  openEnded: readonly string[]
  andOr: readonly string[]
  vagueQuantifiers: readonly string[]
  negations: readonly string[]
  modals: readonly string[]
  stopwords: readonly string[]
  knownAcronyms: readonly string[]
  dimensionWords: readonly string[]
  labelWords: readonly string[]
  pendingMarkers: readonly string[]
  clarificationMarkers: readonly string[]
  defaultMarkers: readonly string[]
  resultVerbs: readonly string[]
  comparatorsBefore: readonly string[]
  comparatorsAfter: readonly string[]
  determiners: readonly string[]
  preverbs: readonly string[]
  relativeWords: readonly string[]
  conjunctions: readonly string[]
  emptyMarkers: readonly string[]
  fileColumns: readonly string[]
  units: Readonly<Record<string, UnitDefinition>>
  sections: Readonly<Partial<Record<SectionKey, readonly string[]>>>
}

export type RuleSet = { version: string; rules: readonly RuleDefinition[]; dictionaries: Readonly<Record<Lang, Dictionary>> }

export type AnalyzeInput = { text: string; path?: string; lang?: Lang; profile?: Profile }
export type AnalyzeOptions = { rules?: RuleSet; baseline?: readonly string[] }
