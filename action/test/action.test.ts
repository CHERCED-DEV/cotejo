import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { globToRegExp, run, selectSpecs } from '../src/run.js'

let repo: string
const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=Prueba', '-c', 'user.email=prueba@example.com', '-c', 'core.autocrlf=false', ...args], { cwd: repo, encoding: 'utf8' }).trim()

const BASE = '# 099 — Base\n\n## Requisitos\n\n- **FR-9901** La sesión del vendedor en el carrito DEBE expirar tras 15 minutos de inactividad.\n'

beforeAll(() => {
  repo = mkdtempSync(join(tmpdir(), 'cotejo-action-'))
  git('init', '-q', '-b', 'main')
  mkdirSync(join(repo, 'specs', '099-base'), { recursive: true })
  mkdirSync(join(repo, 'specs', '100-otra'), { recursive: true })
  writeFileSync(join(repo, 'specs', '099-base', 'spec.md'), BASE)
  writeFileSync(join(repo, 'specs', '100-otra', 'spec.md'), '# 100 — Otra\n\n## Requisitos\n\n- **FR-10001** Algo de forma rápida.\n')
  git('add', '-A')
  git('commit', '-q', '-m', 'base')
})

afterAll(() => {
  rmSync(repo, { recursive: true, force: true })
})

describe('GitHub Action', () => {
  it('traduce los patrones glob', () => {
    expect(globToRegExp('specs/**/spec.md').test('specs/047-x/spec.md')).toBe(true)
    expect(globToRegExp('specs/**/spec.md').test('specs/spec.md')).toBe(true)
    expect(globToRegExp('specs/*.md').test('specs/a/b.md')).toBe(false)
    expect(selectSpecs(['specs/a/spec.md', 'README.md', 'specs/a/plan.md'], ['specs/**/spec.md', 'specs/**/plan.md'])).toEqual(['specs/a/plan.md', 'specs/a/spec.md'])
  })

  it('en un PR que agrega una contradicción de valor, revisa solo la spec cambiada y anota las dos líneas', () => {
    const base = git('rev-parse', 'HEAD')
    writeFileSync(join(repo, 'specs', '099-base', 'spec.md'), `${BASE}- **FR-9902** La sesión del vendedor en el carrito DEBE expirar tras 30 minutos de inactividad.\n`)
    git('commit', '-qam', 'contradiccion')
    const head = git('rev-parse', 'HEAD')
    const eventPath = join(repo, '..', `evento-${Date.now()}.json`)
    writeFileSync(eventPath, JSON.stringify({ pull_request: { base: { sha: base }, head: { sha: head } } }))
    const summaryPath = join(repo, '..', `resumen-${Date.now()}.md`)
    const logs: string[] = []
    const code = run({ GITHUB_EVENT_PATH: eventPath, GITHUB_STEP_SUMMARY: summaryPath, INPUT_SARIF: 'cotejo.sarif' }, repo, (s) => logs.push(s))
    expect(code).toBe(0)
    const sarif = JSON.parse(readFileSync(join(repo, 'cotejo.sarif'), 'utf8'))
    const conflict = sarif.runs[0].results.filter((r: { ruleId: string }) => r.ruleId === 'conflict.value')
    expect(conflict.map((r: { locations: Array<{ physicalLocation: { artifactLocation: { uri: string }; region: { startLine: number } } }> }) => [r.locations[0]?.physicalLocation.artifactLocation.uri, r.locations[0]?.physicalLocation.region.startLine])).toEqual([
      ['specs/099-base/spec.md', 5],
      ['specs/099-base/spec.md', 6],
    ])
    const uris = new Set(sarif.runs[0].results.map((r: { locations: Array<{ physicalLocation: { artifactLocation: { uri: string } } }> }) => r.locations[0]?.physicalLocation.artifactLocation.uri))
    expect(uris.has('specs/100-otra/spec.md')).toBe(false)
    expect(readFileSync(summaryPath, 'utf8')).toContain('Specs analizadas: 1 (solo las que cambian en este evento)')
    expect(logs.join('')).toContain('conflict.value')
    rmSync(eventPath)
    rmSync(summaryPath)
  })

  it('sin evento revisa todas las specs y falla solo si se pide', () => {
    const logs: string[] = []
    expect(run({ INPUT_SARIF: 'todo.sarif' }, repo, (s) => logs.push(s))).toBe(0)
    const sarif = JSON.parse(readFileSync(join(repo, 'todo.sarif'), 'utf8'))
    expect(sarif.runs[0].properties.totalResults).toBeGreaterThan(0)
    expect(run({ INPUT_SARIF: 'todo.sarif', INPUT_FALLA_CON: 'error' }, repo, () => undefined)).toBe(1)
  })

  it('respeta el tope de resultados del SARIF y dice cuántos quedaron fuera', () => {
    expect(run({ INPUT_SARIF: 'tope.sarif', INPUT_MAX_RESULTADOS: '1' }, repo, () => undefined)).toBe(0)
    const sarif = JSON.parse(readFileSync(join(repo, 'tope.sarif'), 'utf8'))
    expect(sarif.runs[0].results).toHaveLength(1)
    expect(sarif.runs[0].results[0].level).toBe('error')
    expect(sarif.runs[0].properties.omittedResults).toBe(sarif.runs[0].properties.totalResults - 1)
  })
})
