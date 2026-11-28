import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { indexRepo, parseArgs, traceUnits } from 'cotejo'
import { CORE_VERSION } from 'cotejo-core'
import { loadIndex, possiblyImplemented, type LoadedIndex, type TraceOptions, type TraceResult } from 'cotejo-trace'
import { ROOT } from './corpus.js'

export type TraceTruth = Array<{ id: string; existe: boolean; texto: string; archivos: string[] }>

export const SPIKE_SCOPE = ['app', 'components', 'lib', 'content']
export const FIXTURES = join(ROOT, 'packages', 'trace', 'test', 'fixtures')

export function siteDir(env: Readonly<Record<string, string | undefined>> = process.env): string | null {
  const candidates = [env.COTEJO_SITIO, join(ROOT, '..', 'CHERCED-WORLD')].filter((x): x is string => !!x)
  return candidates.map((c) => resolve(c)).find((c) => existsSync(join(c, 'app')) && existsSync(join(c, 'content'))) ?? null
}

export function siteIndex(site: string): LoadedIndex {
  return loadIndex(indexRepo(site, parseArgs(['--incluir', SPIKE_SCOPE.join(','), '--excluir', '**/privado/**']), null))
}

export type Variant = { name: string; options: TraceOptions }

export const VARIANTS: Variant[] = [
  { name: 'bm25 sin puente', options: { lexicon: null, glossary: [] } },
  { name: 'bm25 con léxico genérico', options: { glossary: [] } },
  { name: 'bm25 con léxico y glosario de la spec', options: {} },
]

export function evaluateTrace(results: readonly TraceResult[], truth: TraceTruth) {
  const rows = truth.map((t) => {
    const r = results.find((x) => x.unitId === t.id) as TraceResult
    const top5 = r.top.slice(0, 5)
    const hit = t.existe ? top5.some((h) => t.archivos.some((a) => h.path.startsWith(a))) : null
    const rank = t.existe ? r.top.findIndex((h) => t.archivos.some((a) => h.path.startsWith(a))) + 1 || null : null
    return { id: t.id, existe: t.existe, aciertoTop5: hit, puesto: rank, confianza: r.confidence, top1: r.top[0]?.path ?? null, puntajeTop1: r.top[0]?.score ?? 0 }
  })
  const existing = rows.filter((r) => r.existe)
  const missing = rows.filter((r) => !r.existe)
  return {
    aciertoTop5: existing.filter((r) => r.aciertoTop5).length,
    existentes: existing.length,
    noExistentesSinAfirmacion: missing.filter((r) => r.confianza === 'baja').length,
    noExistentes: missing.length,
    existentesConAfirmacion: existing.filter((r) => r.confianza !== 'baja').length,
    filas: rows,
  }
}

export function runTrace(site: string, top = 5) {
  const loaded = siteIndex(site)
  const truth = JSON.parse(readFileSync(join(FIXTURES, 'traza.json'), 'utf8')) as TraceTruth
  const spec = readFileSync(join(FIXTURES, 'portafolio.md'), 'utf8')
  const { units, glossary } = traceUnits(spec, 'portafolio.md', 'es')
  return {
    archivos: loaded.index.files.length,
    imanes: loaded.index.files.filter((f) => f.magnet).map((f) => f.path),
    variantes: VARIANTS.map((v) => {
      const t0 = performance.now()
      const results = possiblyImplemented(units, loaded, { ...v.options, glossary: v.options.glossary ?? glossary, top })
      return { variante: v.name, ms: Math.round(performance.now() - t0), ...evaluateTrace(results, truth) }
    }),
  }
}

function main() {
  const site = siteDir()
  if (!site) {
    console.error('no encuentro el repo del sitio: define COTEJO_SITIO')
    process.exitCode = 2
    return
  }
  let commit: string
  try {
    commit = execFileSync('git', ['-c', 'core.fsmonitor=false', '-C', site, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim()
  } catch {
    commit = 'desconocido'
  }
  const t0 = performance.now()
  const r = runTrace(site)
  const result = { cotejo: CORE_VERSION, fecha: new Date().toLocaleDateString('sv-SE'), sitio: { commit, alcance: SPIKE_SCOPE }, msTotal: Math.round(performance.now() - t0), ...r }
  const out = join(ROOT, 'bench', 'results')
  mkdirSync(out, { recursive: true })
  writeFileSync(join(out, 'traza-sitio.json'), `${JSON.stringify(result, null, 2)}\n`)
  const md = [
    `# «Posiblemente implementado» contra el sitio (Cotejo ${CORE_VERSION})`,
    '',
    `Sitio en el commit ${commit}, carpetas ${SPIKE_SCOPE.join(', ')} (el alcance del spike de la 014): ${r.archivos} archivos. Imanes: ${r.imanes.join(', ') || 'ninguno'}.`,
    '',
    '| Variante | Acierto en los 5 primeros (existen) | No existen y no se afirma nada | Existen y se afirma | Tiempo de 20 consultas |',
    '|---|---|---|---|---|',
    ...r.variantes.map((v) => `| ${v.variante} | ${v.aciertoTop5}/${v.existentes} | ${v.noExistentesSinAfirmacion}/${v.noExistentes} | ${v.existentesConAfirmacion}/${v.existentes} | ${v.ms} ms |`),
    '',
  ].join('\n')
  writeFileSync(join(out, 'traza-sitio.md'), md)
  console.log(md)
  for (const v of r.variantes) for (const f of v.filas) console.log(v.variante, f.id, f.existe, f.aciertoTop5, f.puesto, f.confianza, f.top1)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) main()
