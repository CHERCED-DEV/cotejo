import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, relative } from 'node:path'
import { DEFAULT_RULES, ingest, mergeFindings, unitBody, type CotejoReport } from 'cotejo-core'
import { buildIndex, loadIndex, possiblyImplemented, traceFindings, type LoadedIndex, type TraceUnit } from 'cotejo-trace'
import { flag, type ParsedArgs } from './args.js'
import type { FileAnalysis } from './analyze-file.js'
import { localDay } from './dates.js'
import { UsageError } from './errors.js'
import type { Io } from './main.js'
import { resolveInsideRoot, toPosix } from './paths.js'
import { runSemantic } from './semantic.js'
import { walkRepo } from './walk.js'

const now = () => performance.now()

function listFlag(args: ParsedArgs, name: string): string[] {
  return (flag(args, name) ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

export function indexRepo(repoDir: string, args: ParsedArgs, generatedAt: string | null) {
  const files = walkRepo(repoDir, { include: listFlag(args, 'incluir'), exclude: listFlag(args, 'excluir') })
  return buildIndex(files, { magnets: listFlag(args, 'imanes'), generatedAt })
}

const indexCache = new Map<string, { loaded: LoadedIndex; base: string }>()

function traceIndex(args: ParsedArgs, io: Io, root: string): { loaded: LoadedIndex; base: string } | null {
  const indexFlag = flag(args, 'indice')
  const repoFlag = flag(args, 'repo')
  if (!indexFlag && !repoFlag) return null
  const key = `${indexFlag ?? ''}|${repoFlag ?? ''}`
  const cached = indexCache.get(key)
  if (cached) return cached
  let entry: { loaded: LoadedIndex; base: string }
  if (indexFlag) {
    const file = resolveInsideRoot(root, indexFlag, io.cwd)
    entry = { loaded: loadIndex(readFileSync(file, 'utf8')), base: repoFlag ? resolveInsideRoot(root, repoFlag, io.cwd) : root }
  } else {
    const repoDir = resolveInsideRoot(root, repoFlag as string, io.cwd)
    entry = { loaded: loadIndex(indexRepo(repoDir, args, null)), base: repoDir }
  }
  indexCache.set(key, entry)
  return entry
}

export function traceUnits(text: string, path: string, lang: 'es' | 'en'): { units: TraceUnit[]; glossary: Array<{ term: string; codeNames: string[] }> } {
  const other = lang === 'es' ? 'en' : 'es'
  const doc = ingest(text, path, [DEFAULT_RULES.dictionaries[lang], DEFAULT_RULES.dictionaries[other]])
  const inRequirements = (s: number | null): boolean => {
    let cur = s
    while (cur !== null) {
      const sec = doc.sections[cur]
      if (!sec) return false
      if (sec.key === 'requirements' || sec.key === 'functionalRequirements' || sec.key === 'nonFunctionalRequirements') return true
      cur = sec.parent
    }
    return false
  }
  const units = doc.units.filter((u) => u.label !== null && (u.kind === 'requirement' || inRequirements(u.section))).map((u) => ({ id: u.label, key: u.key, text: unitBody(u), line: u.line }))
  return { units, glossary: doc.glossary.map((g) => ({ term: g.term, codeNames: g.codeNames })) }
}

export async function extraLayers(a: FileAnalysis, args: ParsedArgs, io: Io, root: string, baseline: readonly string[]): Promise<CotejoReport> {
  let report = a.report
  const t0 = now()
  const index = traceIndex(args, io, root)
  if (index) {
    const { units, glossary } = traceUnits(a.text, a.path, report.lang)
    const self = toPosix(relative(index.base, a.absolute))
    const results = possiblyImplemented(units, index.loaded, { glossary, excludePaths: [self] })
    const findings = traceFindings(results, a.path, DEFAULT_RULES)
    report = mergeFindings(report, { findings, baseline, timingsMs: { C4: now() - t0 } })
  }
  if (args.flags.has('semantica')) {
    const s = await runSemantic(a.text, a.path, report, flag(args, 'modelos'))
    report = mergeFindings(report, { findings: s.findings, models: s.models, onnxRuntime: s.onnxRuntime, timingsMs: s.timings, baseline })
  }
  return report
}

export async function indexCommand(args: ParsedArgs, io: Io, root: string): Promise<number> {
  const repo = flag(args, 'repo') ?? '.'
  const out = flag(args, 'archivo')
  if (!out) throw new UsageError('falta --archivo <indice.json>')
  const repoDir = resolveInsideRoot(root, repo, io.cwd)
  const index = indexRepo(repoDir, args, localDay(io.now(), io.env.TZ))
  const target = resolveInsideRoot(root, out, io.cwd)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, `${JSON.stringify(index)}\n`)
  io.stdout(`índice: ${index.files.length} archivos, ${index.files.filter((f) => f.magnet).length} imanes, fecha ${index.generatedAt}\n`)
  return 0
}
