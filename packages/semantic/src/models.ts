import type { Lang } from 'cotejo-core'

export type ModelPin = { id: string; revision: string; dtype: 'q8'; file: string }

export const SEMANTIC_MODELS: { readonly embeddings: ModelPin; readonly nli: Readonly<Record<Lang, ModelPin>> } = {
  embeddings: { id: 'Xenova/multilingual-e5-small', revision: '761b726dd34fb83930e26aab4e9ac3899aa1fa78', dtype: 'q8', file: 'onnx/model_quantized.onnx' },
  nli: {
    es: { id: 'Xenova/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7', revision: '0864ced79bf1ef851bfaf9dd9de0aa54d735d9d0', dtype: 'q8', file: 'onnx/model_quantized.onnx' },
    en: { id: 'Xenova/nli-deberta-v3-xsmall', revision: '2a4f614a701367a02d51389039afc998faeda637', dtype: 'q8', file: 'onnx/model_quantized.onnx' },
  },
}

export type ModelSource = { sha256?: string; revision?: string }

export function modelSource(source: string | ModelSource | undefined): ModelSource {
  const s = typeof source === 'string' ? { sha256: source } : (source ?? {})
  return { ...(s.sha256 ? { sha256: s.sha256 } : {}), ...(s.revision ? { revision: s.revision } : {}) }
}
