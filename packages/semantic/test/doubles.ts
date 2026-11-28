import { fold } from 'cotejo-core'
import type { Embedder, NliModel, NliPair, NliScores } from 'cotejo-semantic'

const STOP = new Set(['el', 'la', 'los', 'las', 'de', 'del', 'en', 'un', 'una', 'que', 'y', 'o', 'a', 'al', 'con', 'por', 'para', 'se', 'su', 'query', 'sistema', 'debe', 'deben', 'no', 'poder', 'pueda', 'permitir'])

export function words(text: string): string[] {
  return fold(text)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !STOP.has(w))
}

function hash(w: string, dim: number): number {
  let h = 2166136261
  for (let i = 0; i < w.length; i++) h = Math.imul(h ^ w.charCodeAt(i), 16777619)
  return (h >>> 0) % dim
}

export function bagEmbedder(dim = 64): Embedder & { calls: number } {
  const model = {
    id: 'prueba/bolsa-de-palabras',
    sha256: '0'.repeat(64),
    calls: 0,
    async embed(texts: readonly string[]) {
      model.calls++
      return texts.map((t) => {
        const v = new Array<number>(dim).fill(0)
        for (const w of words(t)) v[hash(w, dim)] = (v[hash(w, dim)] as number) + 1
        v[dim - 1] = 0.5
        return v
      })
    },
  }
  return model
}

const NEG = /(?<![a-z])(no|nunca|not|never)(?![a-z])/

export function ruleNli(): NliModel & { batches: NliPair[][] } {
  const model = {
    id: 'prueba/nli-por-reglas',
    sha256: '1'.repeat(64),
    batches: [] as NliPair[][],
    async classify(pairs: readonly NliPair[]): Promise<NliScores[]> {
      model.batches.push([...pairs])
      return pairs.map((p) => {
        const a = new Set(words(p.premise))
        const b = new Set(words(p.hypothesis))
        let inter = 0
        for (const w of a) if (b.has(w)) inter++
        const jaccard = inter / Math.max(1, a.size + b.size - inter)
        const negA = NEG.test(fold(p.premise))
        const negB = NEG.test(fold(p.hypothesis))
        if (negA !== negB && jaccard >= 0.5) return { entailment: 0.02, neutral: 0.03, contradiction: 0.95 }
        if (/solo por correo/.test(fold(p.premise)) && /solo por sms|unicamente por sms/.test(fold(p.hypothesis))) return { entailment: 0.05, neutral: 0.3, contradiction: 0.65 }
        if (jaccard >= 0.5) return { entailment: 0.9, neutral: 0.08, contradiction: 0.02 }
        return { entailment: 0.1, neutral: 0.85, contradiction: 0.05 }
      })
    },
  }
  return model
}
