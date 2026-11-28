import { fold, makeFinding, type Finding, type RuleSet } from 'cotejo-core'
import { loadIndex, type LoadedIndex } from './build.js'
import { DEFAULT_LEXICON } from './default-lexicon.js'
import { splitCode, tokenize } from './tokenize.js'
import type { Confidence, RepoIndex, TraceHit, TraceOptions, TraceResult, TraceUnit } from './types.js'

const r3 = (n: number) => Math.round(n * 1000) / 1000

const PATH_NOISE = new Set(['app', 'src', 'lib', 'components', 'content', 'index', 'page', 'layout', 'lang', 'es', 'en', 'ts', 'tsx', 'js', 'jsx', 'json', 'md', 'mdx'])

export function bridgeTerms(text: string, options: TraceOptions): string[] {
  const plain = tokenize(text)
  const out: string[] = []
  const lexicon = options.lexicon === null ? null : (options.lexicon ?? DEFAULT_LEXICON)
  if (lexicon) for (const t of plain) for (const en of lexicon.terms[t] ?? []) out.push(...splitCode(en))
  const folded = fold(text)
  for (const g of options.glossary ?? []) {
    const term = fold(g.term).trim()
    if (!term) continue
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}(?:s|es)?(?![\\p{L}\\p{N}])`, 'u')
    if (!re.test(folded)) continue
    for (const name of g.codeNames) out.push(...splitCode(name))
  }
  return [...new Set(out)].filter((t) => !plain.includes(t))
}

function scoreMap(loaded: LoadedIndex, terms: readonly string[]): Map<string, { score: number; terms: string[] }> {
  const out = new Map<string, { score: number; terms: string[] }>()
  if (terms.length === 0) return out
  for (const r of loaded.search.search(terms.join(' '), { fields: ['path', 'body'], boost: { path: 2 }, combineWith: 'OR' })) {
    out.set(String(r.path), { score: r.score, terms: [...r.terms] })
  }
  return out
}

function confidenceOf(top: readonly TraceHit[]): Confidence {
  const first = top[0]
  if (!first) return 'baja'
  if (first.scores.idLiteral > 0) return 'alta'
  if (first.pathTerms.length >= 2) return 'alta'
  if (first.pathTerms.length === 1 && !first.magnet) return 'media'
  return 'baja'
}

export function possiblyImplemented(units: readonly TraceUnit[], index: RepoIndex | LoadedIndex, options: TraceOptions = {}): TraceResult[] {
  const loaded: LoadedIndex = 'search' in index && 'byPath' in index ? index : loadIndex(index as RepoIndex)
  const topN = options.top ?? 3
  const penalty = options.magnetPenalty ?? 0.5
  return units.map((u) => {
    const plain = [...new Set(tokenize(u.text))]
    const bridged = bridgeTerms(u.text, options)
    const bm25 = scoreMap(loaded, plain)
    const bridge = scoreMap(loaded, [...plain, ...bridged])
    const idFiles = new Set(u.id ? (loaded.index.idMentions[u.id] ?? []) : [])
    const excluded = new Set(options.excludePaths ?? [])
    const paths = new Set([...bm25.keys(), ...bridge.keys(), ...idFiles].filter((p) => !excluded.has(p)))
    const queryTerms = new Set([...plain, ...bridged])
    const hits: TraceHit[] = [...paths].map((path) => {
      const meta = loaded.byPath.get(path)
      const magnet = meta?.magnet ?? false
      const b = bm25.get(path)?.score ?? 0
      const br = bridge.get(path)?.score ?? 0
      const id = idFiles.has(path) ? 1 : 0
      const kind = meta?.kind ?? 'other'
      const pathTerms = kind === 'ui-text' ? [] : [...new Set(splitCode(path))].filter((t) => queryTerms.has(t) && !PATH_NOISE.has(t))
      const terms = [...new Set([...(bridge.get(path)?.terms ?? []), ...(bm25.get(path)?.terms ?? [])])].sort()
      const score = (br || b) * (magnet ? penalty : 1) + id * 1000
      return { path, kind, magnet, score: r3(score), scores: { bm25: r3(b), bridge: r3(br), idLiteral: id }, terms, pathTerms }
    })
    hits.sort((a, b) => b.score - a.score || (a.path < b.path ? -1 : 1))
    const top = hits.slice(0, Math.max(topN, 0))
    return { unitId: u.id, key: u.key ?? null, line: u.line ?? null, text: u.text, query: { plain, bridged }, top, confidence: confidenceOf(top) }
  })
}

export function rankAll(units: readonly TraceUnit[], index: RepoIndex | LoadedIndex, options: TraceOptions = {}): TraceResult[] {
  return possiblyImplemented(units, index, { ...options, top: Number.MAX_SAFE_INTEGER })
}

export function traceFindings(results: readonly TraceResult[], file: string, rules: RuleSet, minimum: Confidence = 'media'): Finding[] {
  const rule = rules.rules.find((r) => r.id === 'trace.possibly-implemented' && r.enabled)
  if (!rule) return []
  const accepted: Confidence[] = minimum === 'alta' ? ['alta'] : minimum === 'media' ? ['alta', 'media'] : ['alta', 'media', 'baja']
  return results
    .filter((r) => r.top.length > 0 && accepted.includes(r.confidence))
    .map((r) => {
      const first = r.top[0] as TraceHit
      const files = r.top.map((h) => h.path)
      return makeFinding({
        rule,
        evidence: [{ file, line: r.line ?? 1, column: 1, unitId: r.unitId, fragment: r.text.length > 240 ? `${r.text.slice(0, 239)}…` : r.text }],
        key: [r.unitId ?? r.key ?? r.text, files],
        layers: ['C4'],
        score: Math.min(1, first.scores.idLiteral > 0 ? 0.9 : r.confidence === 'alta' ? 0.7 : 0.5),
        components: {
          confidence: r.confidence,
          files: files.join(', '),
          terms: [...new Set(r.top.flatMap((h) => h.pathTerms.concat(h.terms.slice(0, 4))))].slice(0, 8).join(', '),
          bm25: first.scores.bm25,
          bridge: first.scores.bridge,
          idLiteral: first.scores.idLiteral,
          magnet: first.magnet ? 'sí' : 'no',
        },
      })
    })
}
