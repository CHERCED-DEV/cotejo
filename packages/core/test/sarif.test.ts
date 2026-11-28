import { describe, expect, it } from 'vitest'
import { analyze, toSarif } from 'cotejo-core'

function bigSpec(): string {
  const lines = ['# Spec grande', '', '## Requisitos funcionales', '']
  for (let i = 1; i <= 1100; i++) lines.push(`- **FR-${String(i).padStart(4, '0')}**: El módulo ${i} DEBE responder de forma rápida al operador número ${i}.`)
  lines.push('- **FR-2001**: La sesión del vendedor en el carrito DEBE expirar tras 15 minutos de inactividad.')
  lines.push('- **FR-2002**: La sesión del vendedor en el carrito DEBE expirar tras 30 minutos de inactividad.')
  lines.push('')
  return lines.join('\n')
}

describe('SARIF 2.1.0', () => {
  it('con más de 1.000 hallazgos lleva los 1.000 más severos y dice cuántos quedaron fuera', () => {
    const report = analyze({ text: bigSpec(), path: 'specs/grande.md' })
    expect(report.findings.length).toBeGreaterThan(1000)
    const sarif = toSarif(report)
    const run = sarif.runs[0]
    expect(run?.results).toHaveLength(1000)
    expect(run?.results[0]?.level).toBe('error')
    expect(run?.results[1]?.level).toBe('error')
    expect(run?.properties.omittedResults).toBe((run?.properties.totalResults ?? 0) - 1000)
    expect(run?.properties.omittedResults).toBeGreaterThan(0)
    const levels = run?.results.map((r) => r.level) ?? []
    const rank = { error: 0, warning: 1, note: 2 }
    for (let i = 1; i < levels.length; i++) expect(rank[levels[i - 1] as 'error']).toBeLessThanOrEqual(rank[levels[i] as 'error'])
  })

  it('una contradicción de valor se anota en las dos líneas en conflicto', () => {
    const report = analyze({ text: bigSpec(), path: 'specs/grande.md' })
    const sarif = toSarif(report, { max: 10 })
    const conflict = sarif.runs[0]?.results.filter((r) => r.ruleId === 'conflict.value') ?? []
    expect(conflict.map((r) => r.locations[0]?.physicalLocation.region.startLine)).toEqual([1105, 1106])
    expect(conflict.map((r) => r.locations[0]?.physicalLocation.artifactLocation.uri)).toEqual(['specs/grande.md', 'specs/grande.md'])
    expect(new Set(conflict.map((r) => r.partialFingerprints['cotejo/v1'])).size).toBe(2)
    expect(conflict[0]?.relatedLocations?.[0]?.physicalLocation.region.startLine).toBe(1106)
    expect(sarif.runs[0]?.tool.driver.rules.map((r) => r.id)).toContain('conflict.value')
  })
})
