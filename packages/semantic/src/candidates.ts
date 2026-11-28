import type { Candidate, CandidateOptions, SemanticUnit, Vector } from './types.js'

export const pairKey = (a: SemanticUnit, b: SemanticUnit): string => [a.key, b.key].sort().join('|')

function normalize(v: Vector): Float64Array {
  const out = new Float64Array(v.length)
  let norm = 0
  for (let i = 0; i < v.length; i++) norm += (v[i] as number) * (v[i] as number)
  const n = Math.sqrt(norm) || 1
  for (let i = 0; i < v.length; i++) out[i] = (v[i] as number) / n
  return out
}

function dot(a: Float64Array, b: Float64Array): number {
  let s = 0
  for (let i = 0; i < a.length; i++) s += (a[i] as number) * (b[i] as number)
  return s
}

const r3 = (n: number) => Math.round(n * 1000) / 1000

export async function semanticCandidates(units: readonly SemanticUnit[], options: CandidateOptions): Promise<Candidate[]> {
  const k = options.k ?? 5
  const threshold = options.threshold ?? 0.86
  const batch = options.batchSize ?? 32
  const prefix = options.prefix ?? 'query: '
  const vectors: Float64Array[] = []
  for (let i = 0; i < units.length; i += batch) {
    const slice = units.slice(i, i + batch).map((u) => `${prefix}${u.text}`)
    const out = await options.model.embed(slice)
    if (out.length !== slice.length) throw new Error('cotejo-semantic: el modelo devolvió otra cantidad de vectores')
    for (const v of out) vectors.push(normalize(v))
  }
  const near: Array<Array<[number, number]>> = units.map(() => [])
  for (let i = 0; i < units.length; i++) {
    for (let j = i + 1; j < units.length; j++) {
      const c = dot(vectors[i] as Float64Array, vectors[j] as Float64Array)
      if (c >= threshold) {
        ;(near[i] as Array<[number, number]>).push([j, c])
        ;(near[j] as Array<[number, number]>).push([i, c])
      }
    }
  }
  const pairs = new Map<string, Candidate>()
  near.forEach((list, i) => {
    list.sort((x, y) => y[1] - x[1] || x[0] - y[0])
    for (const [j, c] of list.slice(0, k)) {
      const a = units[Math.min(i, j)] as SemanticUnit
      const b = units[Math.max(i, j)] as SemanticUnit
      const key = pairKey(a, b)
      if (options.exclude?.has(key) || pairs.has(key)) continue
      pairs.set(key, { a, b, cosine: r3(c) })
    }
  })
  return [...pairs.values()].sort((x, y) => y.cosine - x.cosine || (pairKey(x.a, x.b) < pairKey(y.a, y.b) ? -1 : 1))
}
