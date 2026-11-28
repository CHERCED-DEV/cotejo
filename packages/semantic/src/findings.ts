import { makeFinding, type Finding, type RuleSet } from 'cotejo-core'
import type { NliRanking, RankedPair } from './types.js'

export type SemanticFindingOptions = { top?: number; contradictionThreshold?: number; entailmentThreshold?: number }

function evidence(file: string, p: RankedPair) {
  return [p.a, p.b].map((u) => ({ file, line: u.line ?? 1, column: 1, unitId: u.id, fragment: u.text.length > 240 ? `${u.text.slice(0, 239)}…` : u.text }))
}

export function semanticFindings(ranking: NliRanking, file: string, rules: RuleSet, options: SemanticFindingOptions = {}): Finding[] {
  const top = options.top ?? 50
  const out: Finding[] = []
  const near = rules.rules.find((r) => r.id === 'semantic.near-duplicate' && r.enabled)
  const contra = rules.rules.find((r) => r.id === 'semantic.contradiction' && r.enabled)
  const entMin = options.entailmentThreshold ?? Number(near?.params.entailment ?? 0.5)
  const conMin = options.contradictionThreshold ?? Number(contra?.params.contradiction ?? 0.9)
  if (near) {
    ranking.nearDuplicates
      .filter((p) => p.entailment >= entMin)
      .slice(0, top)
      .forEach((p, i) => {
        out.push(
          makeFinding({
            rule: near,
            evidence: evidence(file, p),
            key: [[p.a.key, p.b.key].sort(), 'near'],
            layers: ['C2', 'C3'],
            score: p.entailment,
            components: { rank: i + 1, cosine: p.cosine, entailment: p.entailment, threshold: entMin },
          }),
        )
      })
  }
  if (contra) {
    ranking.contradictions
      .filter((p) => p.contradiction >= conMin)
      .slice(0, top)
      .forEach((p, i) => {
        out.push(
          makeFinding({
            rule: contra,
            evidence: evidence(file, p),
            key: [[p.a.key, p.b.key].sort(), 'contradiction'],
            layers: ['C2', 'C3'],
            score: p.contradiction,
            components: { rank: i + 1, cosine: p.cosine, contradiction: p.contradiction, threshold: conMin },
          }),
        )
      })
  }
  return out
}
