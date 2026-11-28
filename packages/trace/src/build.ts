import MiniSearch from 'minisearch'
import { processTerm, splitCode, tokenize } from './tokenize.js'
import type { FileKind, IndexedFile, RepoFile, RepoIndex } from './types.js'

type Doc = { id: number; path: string; body: string }

export const SEARCH_OPTIONS = { fields: ['path', 'body'], storeFields: ['path'], tokenize, processTerm }

const ID_IN_TEST = /(?<![\p{L}\p{N}_-])([A-Z][A-Z0-9]{0,5}-\d{1,5})(?![\p{L}\p{N}_]|-\d)/gu

export function classify(path: string): FileKind {
  const p = path.replace(/\\/g, '/')
  if (/(^|\/)(tests?|__tests__|e2e|spec)\/|\.(test|spec)\.[cm]?[jt]sx?$/.test(p) && !/\.md$/.test(p)) return 'test'
  if (/(^|\/)(adrs?|decisions)\//i.test(p)) return 'adr'
  if (/(^|\/)specs?\/.*\.md$|(^|\/)(spec|plan|tasks|requirements|design)\.md$/i.test(p)) return 'spec'
  if (/(^|\/)(i18n|locales?|lang|messages)\/.*\.(json|ya?ml)$/i.test(p)) return 'ui-text'
  if (/\.(m?[jt]sx?|cjs|scss|css|py|go|rs|java|kt|swift|cs|vue|svelte)$/.test(p)) return 'code'
  return 'other'
}

function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] as number
}

export type BuildOptions = { magnets?: readonly string[]; generatedAt?: string | null }

export function buildIndex(files: readonly RepoFile[], options: BuildOptions = {}): RepoIndex {
  const ordered = [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  const docs: Doc[] = ordered.map((f, id) => ({ id, path: f.path.replace(/\\/g, '/'), body: f.text }))
  const unique = docs.map((d) => new Set(tokenize(d.body)).size)
  const p95 = percentile(unique, 0.95)
  const explicit = new Set((options.magnets ?? []).map((m) => m.replace(/\\/g, '/')))
  const indexed: IndexedFile[] = docs.map((d, i) => {
    const kind = classify(d.path)
    const dataLike = /(^|\/)(content|data|fixtures)\//.test(d.path) || kind === 'ui-text' || /\.(json|ya?ml)$/.test(d.path)
    const magnet = explicit.has(d.path) || (dataLike && (unique[i] as number) >= p95 && (unique[i] as number) > 200)
    return { path: d.path, kind, magnet, terms: unique[i] as number }
  })
  const idMentions: Record<string, string[]> = {}
  docs.forEach((d, i) => {
    if ((indexed[i] as IndexedFile).kind !== 'test') return
    for (const m of d.body.matchAll(ID_IN_TEST)) {
      const id = m[1] as string
      const list = (idMentions[id] ??= [])
      if (!list.includes(d.path)) list.push(d.path)
    }
  })
  const search = new MiniSearch<Doc>(SEARCH_OPTIONS)
  search.addAll(docs)
  return { schemaVersion: 1, generatedAt: options.generatedAt ?? null, files: indexed, idMentions, search: search.toJSON() }
}

export type LoadedIndex = { index: RepoIndex; search: MiniSearch<Doc>; byPath: Map<string, IndexedFile> }

export function loadIndex(index: RepoIndex | string): LoadedIndex {
  const parsed: RepoIndex = typeof index === 'string' ? (JSON.parse(index) as RepoIndex) : index
  if (parsed.schemaVersion !== 1) throw new Error('cotejo-trace: versión de índice no admitida')
  const search = MiniSearch.loadJS<Doc>(parsed.search as Parameters<typeof MiniSearch.loadJS>[0], SEARCH_OPTIONS)
  return { index: parsed, search, byPath: new Map(parsed.files.map((f) => [f.path, f])) }
}

export { splitCode }
