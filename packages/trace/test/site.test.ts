import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { traceUnits } from 'cotejo'
import { DEFAULT_RULES } from 'cotejo-core'
import { possiblyImplemented, traceFindings } from 'cotejo-trace'
import { evaluateTrace, FIXTURES, siteDir, siteIndex, type TraceTruth } from '../../../bench/traza.js'

const site = siteDir()

describe.skipIf(!site)('20 requisitos del portafolio contra el repo del sitio (SC-4706)', () => {
  const truth = JSON.parse(readFileSync(join(FIXTURES, 'traza.json'), 'utf8')) as TraceTruth
  const spec = readFileSync(join(FIXTURES, 'portafolio.md'), 'utf8')
  const { units, glossary } = traceUnits(spec, 'portafolio.md', 'es')
  let loaded: ReturnType<typeof siteIndex>
  beforeAll(() => {
    loaded = siteIndex(site as string)
  })

  it('lee los 20 requisitos y el glosario que hace de puente', () => {
    expect(units.map((u) => u.id)).toEqual(truth.map((t) => t.id))
    expect(glossary.length).toBe(20)
  })

  it('con el puente del glosario, 8 de 10 o más de los que existen aparecen en los 5 primeros', () => {
    const results = possiblyImplemented(units, loaded, { glossary, top: 5 })
    const e = evaluateTrace(results, truth)
    expect(e.aciertoTop5).toBeGreaterThanOrEqual(8)
  })

  it('el feed RSS aparece entre los tres primeros con app/[lang]/feed.xml/', () => {
    const [rss] = possiblyImplemented(units.filter((u) => u.id === 'T-01'), loaded, { glossary })
    expect(rss?.top.slice(0, 3).some((h) => h.path.startsWith('app/[lang]/feed.xml/'))).toBe(true)
  })

  it('en los que no existen casi nunca afirma nada, y nunca dice «ya existe»', () => {
    const results = possiblyImplemented(units, loaded, { glossary })
    const e = evaluateTrace(results, truth)
    expect(e.noExistentesSinAfirmacion).toBeGreaterThanOrEqual(7)
    const findings = traceFindings(results, 'portafolio.md', DEFAULT_RULES)
    for (const f of findings) {
      expect(f.severity).toBe('note')
      expect(f.layers).toEqual(['C4'])
      expect(f.why.es).toContain('Posiblemente implementado')
      expect(f.why.es).not.toMatch(/^Ya existe/)
    }
  })
})
