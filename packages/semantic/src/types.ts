export type Vector = ArrayLike<number>

export type Embedder = {
  id: string
  sha256?: string
  revision?: string
  embed(texts: readonly string[]): Promise<Vector[]>
}

export type NliScores = { entailment: number; neutral: number; contradiction: number }
export type NliPair = { premise: string; hypothesis: string }

export type NliModel = {
  id: string
  sha256?: string
  revision?: string
  classify(pairs: readonly NliPair[]): Promise<NliScores[]>
}

export type SemanticUnit = { id: string | null; key: string; text: string; line?: number }

export type Candidate = { a: SemanticUnit; b: SemanticUnit; cosine: number }

export type CandidateOptions = {
  model: Embedder
  k?: number
  threshold?: number
  prefix?: string
  batchSize?: number
  exclude?: ReadonlySet<string>
}

export type NliCuts = {
  k?: number
  lexicalFilter?: boolean
  oneDirectionFirst?: boolean
  lengthBatches?: boolean
  cache?: Map<string, NliScores>
  batchSize?: number
}

export type NliOptions = {
  model: NliModel
  cuts?: NliCuts
  lowercaseModals?: boolean
  contradictionThreshold?: number
  entailmentThreshold?: number
}

export type RankedPair = {
  a: SemanticUnit
  b: SemanticUnit
  cosine: number
  forward: NliScores
  backward: NliScores | null
  contradiction: number
  entailment: number
}

export type NliStats = { candidates: number; afterK: number; afterLexical: number; inferences: number; cacheHits: number; batches: number }

export type NliRanking = {
  contradictions: RankedPair[]
  nearDuplicates: RankedPair[]
  stats: NliStats
}
