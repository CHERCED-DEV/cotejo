import { modelSource, type ModelSource } from './models.js'
import type { Embedder, NliModel, NliScores } from './types.js'

export type FeatureExtractor = (texts: string[], options: { pooling: 'mean'; normalize: boolean }) => Promise<{ data: ArrayLike<number>; dims: readonly number[] }>

export function transformersEmbedder(extractor: FeatureExtractor, id: string, source?: string | ModelSource): Embedder {
  return {
    id,
    ...modelSource(source),
    async embed(texts) {
      const out = await extractor([...texts], { pooling: 'mean', normalize: true })
      const dim = out.dims[out.dims.length - 1] as number
      return texts.map((_, i) => Array.from({ length: dim }, (_v, d) => out.data[i * dim + d] as number))
    },
  }
}

export type SequenceTokenizer = (premises: string[], options: { text_pair: string[]; padding: boolean; truncation: boolean }) => unknown
export type SequenceClassifier = ((inputs: unknown) => Promise<{ logits: { data: ArrayLike<number>; dims: readonly number[] } }>) & { config: { id2label: Record<string, string> } }

function softmax(row: readonly number[]): number[] {
  const m = Math.max(...row)
  const ex = row.map((x) => Math.exp(x - m))
  const sum = ex.reduce((a, b) => a + b, 0)
  return ex.map((x) => x / sum)
}

export function transformersNli(tokenizer: SequenceTokenizer, model: SequenceClassifier, id: string, source?: string | ModelSource): NliModel {
  const labels = Object.fromEntries(Object.entries(model.config.id2label).map(([i, l]) => [l.toLowerCase(), Number(i)]))
  const idx = (name: string) => {
    const v = labels[name]
    if (v === undefined) throw new Error(`cotejo-semantic: el modelo NLI no trae la etiqueta «${name}»`)
    return v
  }
  const ent = idx('entailment')
  const neu = idx('neutral')
  const con = idx('contradiction')
  return {
    id,
    ...modelSource(source),
    async classify(pairs) {
      const enc = tokenizer(
        pairs.map((p) => p.premise),
        { text_pair: pairs.map((p) => p.hypothesis), padding: true, truncation: true },
      )
      const { logits } = await model(enc)
      const cols = logits.dims[logits.dims.length - 1] as number
      return pairs.map((_, r) => {
        const p = softmax(Array.from({ length: cols }, (_v, c) => logits.data[r * cols + c] as number))
        return { entailment: p[ent] as number, neutral: p[neu] as number, contradiction: p[con] as number } satisfies NliScores
      })
    },
  }
}
