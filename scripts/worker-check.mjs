import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'packages', 'core', 'dist')

const context = vm.createContext({ performance: { now: () => 0 } })
for (const name of ['process', 'Buffer', 'require', 'module', 'fetch', 'setTimeout', 'TextEncoder', 'URL']) {
  if (vm.runInContext(`typeof ${name}`, context) !== 'undefined') throw new Error(`el contexto expone ${name}`)
}

const cache = new Map()
async function load(path) {
  const cached = cache.get(path)
  if (cached) return cached
  const mod = new vm.SourceTextModule(readFileSync(path, 'utf8'), { identifier: path, context })
  cache.set(path, mod)
  return mod
}

const entry = await load(join(dist, 'index.js'))
await entry.link(async (specifier, referencing) => {
  if (!specifier.startsWith('.')) throw new Error(`el núcleo importa un módulo externo: ${specifier}`)
  return load(resolve(dirname(referencing.identifier), specifier))
})
await entry.evaluate()
const core = entry.namespace
const text = ['# T', '', '## Requisitos', '', '- **FR-0001**: La sesión DEBE expirar tras 15 minutos de inactividad.', '- **FR-0002**: La sesión DEBE expirar tras 30 minutos de inactividad.', ''].join('\n')
const report = core.analyze({ text, path: 'spec.md' })
const rules = report.findings.map((f) => f.rule)
if (!rules.includes('conflict.value')) throw new Error(`resultado inesperado: ${rules.join(',')}`)
console.log(`núcleo ${core.CORE_VERSION} en un contexto sin APIs de Node ni del DOM: ${report.findings.length} hallazgos, hash ${core.reportHash(report).slice(0, 12)}`)
