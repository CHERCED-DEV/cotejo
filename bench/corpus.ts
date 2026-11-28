import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), basenameIsDist() ? '../..' : '..')

function basenameIsDist(): boolean {
  return /[\\/]dist$/.test(dirname(fileURLToPath(import.meta.url)))
}

type ManifestEntry = { semilla: number; 'spec-sintetica.md': string; 'truth.json': string }
type Manifest = { semillas: ManifestEntry[] }

export const MANIFEST: Manifest = JSON.parse(readFileSync(join(ROOT, 'corpus', 'semillas.json'), 'utf8')) as Manifest
export const SEEDS: number[] = MANIFEST.semillas.map((s) => s.semilla)

const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex')

export function pythonCommand(): string | null {
  for (const cmd of ['python3', 'python']) {
    const r = spawnSync(cmd, ['--version'], { encoding: 'utf8' })
    if (r.status === 0 && /Python 3/.test(`${r.stdout}${r.stderr}`)) return cmd
  }
  return null
}

export type Corpus = { seed: number; dir: string; spec: string; truth: string; hashes: { spec: string; truth: string } }

export function ensureCorpus(seed: number): Corpus {
  const entry = MANIFEST.semillas.find((s) => s.semilla === seed)
  if (!entry) throw new Error(`semilla sin manifiesto: ${seed}`)
  const dir = join(ROOT, 'corpus', 'out', `semilla-${seed}`)
  const spec = join(dir, 'spec-sintetica.md')
  const truth = join(dir, 'truth.json')
  if (!existsSync(spec) || !existsSync(truth)) {
    const py = pythonCommand()
    if (!py) throw new Error('hace falta Python 3 para generar el corpus')
    const r = spawnSync(py, ['-I', join(ROOT, 'corpus', 'generar_corpus.py'), dir, String(seed)], { encoding: 'utf8' })
    if (r.status !== 0) throw new Error(`el generador falló: ${r.stderr}`)
  }
  const hashes = { spec: sha(spec), truth: sha(truth) }
  if (hashes.spec !== entry['spec-sintetica.md'] || hashes.truth !== entry['truth.json']) {
    throw new Error(`la semilla ${seed} no reproduce sus huellas: ${JSON.stringify(hashes)}`)
  }
  return { seed, dir, spec, truth, hashes }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  for (const seed of SEEDS) {
    const c = ensureCorpus(seed)
    console.log(`semilla ${seed}: ${c.hashes.spec.slice(0, 12)} ${c.hashes.truth.slice(0, 12)} ok`)
  }
}
