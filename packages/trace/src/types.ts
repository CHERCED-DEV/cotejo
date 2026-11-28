export type Lexicon = { version: string; terms: Readonly<Record<string, readonly string[]>> }

export type RepoFile = { path: string; text: string }

export type FileKind = 'code' | 'test' | 'ui-text' | 'spec' | 'adr' | 'other'

export type IndexedFile = { path: string; kind: FileKind; magnet: boolean; terms: number }

export type RepoIndex = {
  schemaVersion: 1
  generatedAt: string | null
  files: IndexedFile[]
  idMentions: Record<string, string[]>
  search: unknown
}

export type TraceUnit = { id: string | null; key?: string; text: string; line?: number }

export type GlossaryBridge = ReadonlyArray<{ term: string; codeNames: readonly string[] }>

export type TraceHit = {
  path: string
  kind: FileKind
  magnet: boolean
  score: number
  scores: { bm25: number; bridge: number; idLiteral: number }
  terms: string[]
  pathTerms: string[]
}

export type Confidence = 'alta' | 'media' | 'baja'

export type TraceResult = {
  unitId: string | null
  key: string | null
  line: number | null
  text: string
  query: { plain: string[]; bridged: string[] }
  top: TraceHit[]
  confidence: Confidence
}

export type TraceOptions = {
  glossary?: GlossaryBridge
  lexicon?: Lexicon | null
  top?: number
  magnetPenalty?: number
  excludePaths?: readonly string[]
}
