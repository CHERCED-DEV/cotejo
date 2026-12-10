import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { parseAllDocuments, parseDocument } from 'yaml'

const root = fileURLToPath(new URL('../..', import.meta.url))
const yamlFiles = execFileSync('git', ['ls-files', '*.yml', '*.yaml'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean)

describe('los YAML del repo se pueden leer', () => {
  it.each(yamlFiles)('%s', (file) => {
    const errors = parseAllDocuments(readFileSync(join(root, file), 'utf8')).flatMap((doc) => ('errors' in doc ? doc.errors.map((error) => error.message) : []))
    expect(errors).toEqual([])
  })

  it('el manifiesto de la Action es una acción compuesta y cada nombre de paso es texto', () => {
    const manifest = parseDocument(readFileSync(join(root, 'action', 'action.yml'), 'utf8')).toJS() as { runs: { using: string; steps: Array<{ name?: unknown; uses?: unknown; run?: unknown }> } }
    expect(manifest.runs.using).toBe('composite')
    for (const step of manifest.runs.steps) {
      expect(['string', 'undefined']).toContain(typeof step.name)
      expect(typeof (step.uses ?? step.run)).toBe('string')
    }
  })
})
