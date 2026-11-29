import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { compactSummary, CORE_VERSION, toMarkdown, type CotejoReport, type Lang, type Profile, type RuleSet, type Severity } from 'cotejo-core'
import { flag, parseArgs, type ParsedArgs } from './args.js'
import { analyzeFile, combineSarif, type FileAnalysis } from './analyze-file.js'
import { DEFAULT_BASELINE, entriesFor, fingerprints, readBaseline, writeBaseline, type BaselineStatus } from './baseline.js'
import { localDay } from './dates.js'
import { OutsideRootError, resolveInsideRoot } from './paths.js'
import { loadRules } from './rules.js'
import { UsageError } from './errors.js'
import { extraLayers, indexCommand } from './layers.js'

export { UsageError }

export type Io = {
  cwd: string
  stdout: (s: string) => void
  stderr: (s: string) => void
  now: () => Date
  env: Readonly<Record<string, string | undefined>>
}

const PROFILES: readonly Profile[] = ['speckit', 'cherced', 'breve']
const OUTPUTS = new Map<string, 'json' | 'sarif' | 'markdown' | 'resumen'>([
  ['json', 'json'],
  ['sarif', 'sarif'],
  ['markdown', 'markdown'],
  ['md', 'markdown'],
  ['resumen', 'resumen'],
  ['summary', 'resumen'],
])
const FAIL = new Map<string, Severity | null>([
  ['error', 'error'],
  ['warning', 'warning'],
  ['advertencia', 'warning'],
  ['note', 'note'],
  ['nota', 'note'],
  ['nunca', null],
  ['never', null],
])
const RANK: Record<Severity, number> = { error: 0, warning: 1, note: 2 }

export const HELP = `cotejo ${CORE_VERSION}: revisor de specs local y determinista

Uso:
  cotejo analizar <spec.md...> [--salida json|sarif|markdown|resumen] [--perfil speckit|cherced|breve]
                  [--idioma es|en] [--repo <carpeta>] [--indice <indice.json>] [--semantica --modelos <carpeta>]
                  [--reglas <carpeta>] [--linea-base <archivo>] [--raiz <carpeta>] [--archivo <salida>]
                  [--max 1000] [--falla-con error|warning|note|nunca]
  cotejo indexar --repo <carpeta> --archivo <indice.json> [--incluir app,lib] [--excluir "**/privado/**"]
                  [--imanes content/datos.ts]
  cotejo linea-base crear <spec.md...> | aceptar <spec.md> <huella...> | descartar <spec.md> <huella...> | listar
                  [--archivo .cotejo-baseline.json] [--quien <nombre>] [--motivo <texto>]

Alias en inglés: analyze, index, baseline, --output, --profile, --lang, --rules, --baseline, --root, --out, --fail-on.
Cotejo solo lee dentro de la carpeta raíz, no ejecuta nada del repo analizado y no usa la red.
`

function context(args: ParsedArgs, io: Io) {
  const root = resolve(io.cwd, flag(args, 'raiz') ?? '.')
  if (!existsSync(root)) throw new UsageError(`no existe la carpeta raíz: ${root}`)
  const profileFlag = flag(args, 'perfil')
  if (profileFlag !== undefined && !PROFILES.includes(profileFlag as Profile)) throw new UsageError(`perfil desconocido: ${profileFlag}`)
  const langFlag = flag(args, 'idioma')
  if (langFlag !== undefined && langFlag !== 'es' && langFlag !== 'en') throw new UsageError(`idioma desconocido: ${langFlag}`)
  const rulesDir = flag(args, 'reglas')
  const rules: RuleSet | undefined = rulesDir ? loadRules(resolveInsideRoot(root, rulesDir, io.cwd)) : undefined
  const baselineFlag = flag(args, 'linea-base') ?? flag(args, 'archivo-linea-base')
  const baselinePath = resolveInsideRoot(root, baselineFlag ?? DEFAULT_BASELINE, baselineFlag ? io.cwd : root)
  return { root, profile: profileFlag as Profile | undefined, lang: langFlag as Lang | undefined, rules, baselinePath }
}

function write(args: ParsedArgs, io: Io, root: string, content: string) {
  const out = flag(args, 'archivo')
  if (!out) {
    io.stdout(content)
    return
  }
  const target = resolveInsideRoot(root, out, io.cwd)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, content)
}

async function analyzeCommand(args: ParsedArgs, io: Io): Promise<number> {
  if (args.positional.length === 0) throw new UsageError('falta la ruta de la spec')
  const output = OUTPUTS.get((flag(args, 'salida') ?? 'json').toLowerCase())
  if (!output) throw new UsageError(`salida desconocida: ${flag(args, 'salida')}`)
  const failRaw = (flag(args, 'falla-con') ?? 'error').toLowerCase()
  if (!FAIL.has(failRaw)) throw new UsageError(`--falla-con desconocido: ${failRaw}`)
  const failOn = FAIL.get(failRaw) ?? null
  const max = Number(flag(args, 'max') ?? 1000)
  if (!Number.isInteger(max) || max < 0) throw new UsageError('--max debe ser un entero positivo')
  const ctx = context(args, io)
  const baseline = existsSync(ctx.baselinePath) ? fingerprints(readBaseline(ctx.baselinePath)) : []
  const analyses: FileAnalysis[] = []
  for (const spec of args.positional) {
    analyses.push(analyzeFile(spec, { root: ctx.root, ...(ctx.profile ? { profile: ctx.profile } : {}), ...(ctx.lang ? { lang: ctx.lang } : {}), ...(ctx.rules ? { rules: ctx.rules } : {}), baseline }, io.cwd))
  }
  const reports: CotejoReport[] = []
  for (const a of analyses) reports.push(await extraLayers(a, args, io, ctx.root, baseline))
  const lang: Lang = ctx.lang ?? reports[0]?.lang ?? 'es'
  let content: string
  if (output === 'json') content = `${JSON.stringify(reports.length === 1 ? reports[0] : reports, null, 2)}\n`
  else if (output === 'sarif') content = `${JSON.stringify(combineSarif(reports, max), null, 2)}\n`
  else if (output === 'markdown') content = reports.map((r) => toMarkdown(r, lang)).join('\n---\n\n')
  else content = reports.map((r) => compactSummary(r, lang)).join('')
  write(args, io, ctx.root, content)
  if (baseline.length > 0) io.stderr(`línea base: ${baseline.length} huellas aceptadas o descartadas no se muestran\n`)
  if (failOn === null) return 0
  return reports.some((r) => r.findings.some((f) => RANK[f.severity] <= RANK[failOn])) ? 1 : 0
}

function baselineCommand(args: ParsedArgs, io: Io): number {
  const [sub, ...rest] = args.positional
  const ctx = context(args, io)
  const file = readBaseline(ctx.baselinePath)
  const by = flag(args, 'quien') ?? io.env.COTEJO_QUIEN ?? io.env.USER ?? io.env.USERNAME ?? 'desconocido'
  const note = flag(args, 'motivo') ?? null
  const at = localDay(io.now(), io.env.TZ)
  const opts = { root: ctx.root, ...(ctx.profile ? { profile: ctx.profile } : {}), ...(ctx.lang ? { lang: ctx.lang } : {}), ...(ctx.rules ? { rules: ctx.rules } : {}) }
  if (sub === 'listar' || sub === 'list') {
    for (const e of file.entries) io.stdout(`${e.status}\t${e.fingerprint.slice(0, 16)}\t${e.rule}\t${e.file}${e.unitId ? ` ${e.unitId}` : ''}\t${e.by} ${e.at}${e.note ? `\t${e.note}` : ''}\n`)
    return 0
  }
  if (sub === 'crear' || sub === 'create') {
    if (rest.length === 0) throw new UsageError('falta la ruta de la spec')
    const added = rest.flatMap((spec) => entriesFor(analyzeFile(spec, opts, io.cwd).report.findings, 'aceptado', by, at, note))
    writeBaseline(ctx.baselinePath, { schemaVersion: 1, entries: [...file.entries, ...added] })
    io.stdout(`línea base: ${added.length} hallazgos aceptados en ${ctx.baselinePath}\n`)
    return 0
  }
  if (sub === 'aceptar' || sub === 'accept' || sub === 'descartar' || sub === 'dismiss') {
    const status: BaselineStatus = sub === 'aceptar' || sub === 'accept' ? 'aceptado' : 'descartado'
    const [spec, ...prints] = rest
    if (!spec || prints.length === 0) throw new UsageError('uso: cotejo linea-base aceptar|descartar <spec.md> <huella...>')
    const report = analyzeFile(spec, opts, io.cwd).report
    const chosen = report.findings.filter((f) => prints.some((p) => f.fingerprint.startsWith(p.toLowerCase()) || f.id === p.toUpperCase()))
    if (chosen.length === 0) throw new UsageError('ninguna huella coincide con los hallazgos actuales')
    writeBaseline(ctx.baselinePath, { schemaVersion: 1, entries: [...file.entries.filter((e) => !chosen.some((c) => c.fingerprint === e.fingerprint)), ...entriesFor(chosen, status, by, at, note)] })
    io.stdout(`línea base: ${chosen.length} hallazgos ${status === 'aceptado' ? 'aceptados' : 'descartados'}\n`)
    return 0
  }
  throw new UsageError('uso: cotejo linea-base crear|aceptar|descartar|listar')
}

export async function main(argv: readonly string[], io: Io): Promise<number> {
  const args = parseArgs(argv)
  try {
    if (args.flags.has('version')) {
      io.stdout(`${CORE_VERSION}\n`)
      return 0
    }
    if (args.command === null || args.command === 'ayuda' || args.flags.has('ayuda')) {
      io.stdout(HELP)
      return args.command === null && !args.flags.has('ayuda') && argv.length > 0 ? 2 : 0
    }
    if (args.command === 'analizar') return await analyzeCommand(args, io)
    if (args.command === 'linea-base') return baselineCommand(args, io)
    if (args.command === 'indexar') return await indexCommand(args, io, context(args, io).root)
    throw new UsageError(`comando desconocido: ${args.command}`)
  } catch (e) {
    if (e instanceof UsageError || e instanceof OutsideRootError) {
      io.stderr(`cotejo: ${e.message}\n`)
      return 2
    }
    io.stderr(`cotejo: ${(e as Error).message}\n`)
    return 3
  }
}
