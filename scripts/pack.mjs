import { copyFileSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'dist-release')
const all = ['packages/core', 'packages/semantic', 'packages/trace', 'packages/cli', 'packages/mcp']
const requested = process.argv.slice(2)
const packages = (requested.length > 0 ? requested : all).filter((p) => existsSync(join(root, p, 'dist', 'index.js')))
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'

mkdirSync(out, { recursive: true })
for (const pkg of packages) {
  const dir = join(root, pkg)
  const copied = []
  for (const f of ['LICENSE', 'README.md']) {
    const target = join(dir, f)
    if (!existsSync(target)) {
      copyFileSync(join(root, f), target)
      copied.push(target)
    }
  }
  try {
    const r = spawnSync(npm, ['pack', '--pack-destination', out], { cwd: dir, encoding: 'utf8', shell: process.platform === 'win32' })
    if (r.status !== 0) throw new Error(`npm pack falló en ${pkg}: ${r.stderr}`)
    console.log(r.stdout.trim().split('\n').pop())
  } finally {
    for (const f of copied) rmSync(f)
  }
}
