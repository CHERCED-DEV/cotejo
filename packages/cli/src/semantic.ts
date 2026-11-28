import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { DEFAULT_RULES, ingest, unitBody, type CotejoReport, type Finding, type Lang } from 'cotejo-core'
import { nliRank, semanticCandidates, semanticFindings, transformersEmbedder, transformersNli, type FeatureExtractor, type NliScores, type SemanticUnit, type SequenceClassifier, type SequenceTokenizer } from 'cotejo-semantic'
import { UsageError } from './errors.js'

export const EMBEDDING_MODEL = 'Xenova/multilingual-e5-small'
export const NLI_MODELS: Record<Lang, string> = { es: 'Xenova/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7', en: 'Xenova/nli-deberta-v3-xsmall' }

type Transformers = {
  env: { allowRemoteModels: boolean; allowLocalModels: boolean; localModelPath: string; cacheDir: string; backends?: { onnx?: { versions?: Record<string, string> } } }
  pipeline: (task: string, model: string, options: { dtype: string }) => Promise<FeatureExtractor>
  AutoTokenizer: { from_pretrained: (id: string) => Promise<SequenceTokenizer> }
  AutoModelForSequenceClassification: { from_pretrained: (id: string, options: { dtype: string }) => Promise<SequenceClassifier> }
}

function modelHash(dir: string, id: string): string {
  const base = join(dir, ...id.split('/'), 'onnx')
  if (!existsSync(base)) return 'desconocido'
  const files = readdirSync(base).filter((f) => f.endsWith('.onnx') && statSync(join(base, f)).isFile()).sort()
  const preferred = files.find((f) => f.includes('quantized')) ?? files[0]
  return preferred ? createHash('sha256').update(readFileSync(join(base, preferred))).digest('hex') : 'desconocido'
}

export function semanticUnits(text: string, path: string, lang: Lang): SemanticUnit[] {
  const other: Lang = lang === 'es' ? 'en' : 'es'
  const doc = ingest(text, path, [DEFAULT_RULES.dictionaries[lang], DEFAULT_RULES.dictionaries[other]])
  return doc.units
    .filter((u) => u.kind === 'requirement' || u.kind === 'criterion' || u.kind === 'story')
    .map((u) => ({ id: u.unitId, key: u.key, text: unitBody(u), line: u.line }))
    .filter((u) => u.text.split(/\s+/).length >= 4)
}

export function resolvedPairs(report: CotejoReport, units: readonly SemanticUnit[]): Set<string> {
  const byId = new Map<string, string>()
  for (const u of units) if (u.id && !byId.has(u.id)) byId.set(u.id, u.key)
  const out = new Set<string>()
  const rules = new Set(['duplicates.exact', 'duplicates.near-exact', 'conflict.value', 'conflict.polarity'])
  for (const f of report.findings) {
    if (!rules.has(f.rule)) continue
    const keys = f.evidence.map((e) => (e.unitId ? byId.get(e.unitId) : undefined)).filter((k): k is string => !!k)
    for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) out.add([keys[i], keys[j]].sort().join('|'))
  }
  return out
}

export async function runSemantic(text: string, path: string, report: CotejoReport, modelsDir: string | undefined): Promise<{ findings: Finding[]; models: Array<{ id: string; sha256: string }>; onnxRuntime: string | null; timings: { C2: number; C3: number } }> {
  if (!modelsDir) throw new UsageError('--semantica necesita --modelos <carpeta> con los modelos ya descargados; Cotejo no descarga nada al analizar')
  const dir = resolve(modelsDir)
  if (!existsSync(dir)) throw new UsageError(`no existe la carpeta de modelos: ${dir}`)
  let tf: Transformers
  try {
    const name = '@huggingface/transformers'
    tf = (await import(name)) as Transformers
  } catch {
    throw new UsageError('--semantica necesita @huggingface/transformers 4.3.2 instalado junto a Cotejo')
  }
  tf.env.allowRemoteModels = false
  tf.env.allowLocalModels = true
  tf.env.localModelPath = dir
  tf.env.cacheDir = dir
  const lang = report.lang
  const t0 = performance.now()
  const extractor = await tf.pipeline('feature-extraction', EMBEDDING_MODEL, { dtype: 'q8' })
  const units = semanticUnits(text, path, lang)
  const candidates = await semanticCandidates(units, { model: transformersEmbedder(extractor, EMBEDDING_MODEL), exclude: resolvedPairs(report, units) })
  const c2 = performance.now() - t0
  const nliId = NLI_MODELS[lang]
  const tokenizer = await tf.AutoTokenizer.from_pretrained(nliId)
  const model = await tf.AutoModelForSequenceClassification.from_pretrained(nliId, { dtype: 'q8' })
  const cachePath = join(dir, '.cotejo-nli-cache.json')
  const cache = new Map<string, NliScores>(existsSync(cachePath) ? (Object.entries(JSON.parse(readFileSync(cachePath, 'utf8')) as Record<string, NliScores>)) : [])
  const ranking = await nliRank(candidates, { model: transformersNli(tokenizer, model, nliId), cuts: { cache } })
  writeFileSync(cachePath, JSON.stringify(Object.fromEntries([...cache.entries()].sort(([a], [b]) => (a < b ? -1 : 1)))))
  const c3 = performance.now() - t0 - c2
  return {
    findings: semanticFindings(ranking, path, DEFAULT_RULES),
    models: [
      { id: EMBEDDING_MODEL, sha256: modelHash(dir, EMBEDDING_MODEL) },
      { id: nliId, sha256: modelHash(dir, nliId) },
    ],
    onnxRuntime: tf.env.backends?.onnx?.versions?.common ?? null,
    timings: { C2: c2, C3: c3 },
  }
}
