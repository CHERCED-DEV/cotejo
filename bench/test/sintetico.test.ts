import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { analyze, compactSummary, estimateTokens } from 'cotejo-core'
import { ensureCorpus, pythonCommand, SEEDS } from '../corpus.js'
import { evaluate, type Truth } from '../evaluate.js'

const python = pythonCommand()

describe.skipIf(!python)('métrica con el corpus sintético (tres semillas)', () => {
  for (const seed of SEEDS) {
    it(`semilla ${seed}: el generador reproduce sus huellas y C1 cumple SC-4701 a SC-4703`, () => {
      const corpus = ensureCorpus(seed)
      const text = readFileSync(corpus.spec, 'utf8')
      const report = analyze({ text, path: 'spec-sintetica.md' })
      const truth = JSON.parse(readFileSync(corpus.truth, 'utf8')) as Truth
      const s = evaluate(report, truth)
      for (const d of ['id_duplicado', 'referencia_rota', 'duplicado_exacto'] as const) {
        expect(s[d].precision, d).toBe(1)
        expect(s[d].recall, d).toBe(1)
      }
      for (const d of ['acronimo_sin_definir', 'termino_vago', 'contradiccion_numerica', 'polaridad_opuesta'] as const) {
        expect(s[d].precision ?? 0, d).toBeGreaterThanOrEqual(0.95)
        expect(s[d].recall ?? 0, d).toBeGreaterThanOrEqual(0.95)
      }
      expect(report.timingsMs.C1 ?? Infinity).toBeLessThan(5000)
      expect(estimateTokens(compactSummary(report, 'es')) / estimateTokens(text), 'SC-4712').toBeLessThan(0.05)
    })
  }
})
