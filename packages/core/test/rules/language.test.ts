import { describe, expect, it } from 'vitest'
import { only, reqs, run } from '../helpers.js'

describe('lenguaje (diccionarios ES y EN)', () => {
  it('ve los límites de palabra en Unicode: «óptimo» al inicio de palabra no se escapa (lección de la 014)', () => {
    const r = run(reqs(['El catálogo DEBE cargar con un rendimiento óptimo en la app móvil.']))
    const f = only(r, 'language.superlative')
    expect(f.map((x) => x.components.term)).toEqual(['óptimo'])
    expect(f[0]?.evidence[0]?.unitId).toBe('FR-0001')
    expect(f[0]?.score).toBe(0.7)
  })

  it('no marca palabras que solo contienen el término', () => {
    const r = run(reqs(['El sistema DEBE mostrar la rapidez de entrega medida en horas.', 'La adecuación del inventario DEBE revisarse cada mes.']))
    expect(r.findings.filter((f) => f.family === 'language')).toEqual([])
  })

  it('separa vagos, subjetivos, escapatorias, listas abiertas y «y/o»', () => {
    const r = run(
      reqs([
        'El reporte DEBE generarse de forma rápida.',
        'La pantalla DEBE ser fácil de usar.',
        'El sistema DEBE notificar al comprador si es posible.',
        'El pedido DEBE incluir dirección, teléfono, etc.',
        'El supervisor DEBE aprobar y/o rechazar el pedido.',
      ]),
    )
    expect(only(r, 'language.vague').map((f) => f.components.term)).toEqual(['rápida'])
    expect(only(r, 'language.subjective').map((f) => f.components.term)).toEqual(['fácil de usar'])
    expect(only(r, 'language.loophole').map((f) => f.components.term)).toEqual(['si es posible'])
    expect(only(r, 'language.open-ended').map((f) => f.components.term)).toEqual(['etc.'])
    expect(only(r, 'language.and-or').map((f) => f.components.term)).toEqual(['y/o'])
  })

  it('ignora términos dentro de código y de comillas, que son menciones y no uso', () => {
    const r = run(reqs(['El diccionario DEBE incluir `rápido` y «y/o» como ejemplos.']))
    expect(r.findings.filter((f) => f.family === 'language')).toEqual([])
  })

  it('usa el diccionario inglés en specs en inglés', () => {
    const text = ['# Spec', '', '## Requirements', '', '- **FR-001**: The system must respond quickly and be user-friendly where possible.', ''].join('\n')
    const r = run(text)
    expect(r.lang).toBe('en')
    expect(only(r, 'language.vague').map((f) => f.components.term)).toEqual(['quickly'])
    expect(only(r, 'language.subjective').map((f) => f.components.term)).toEqual(['user-friendly'])
    expect(only(r, 'language.loophole').map((f) => f.components.term)).toEqual(['where possible'])
  })

  it('«how many» es una pregunta, no una cantidad vaga; «many» suelto sí lo es', () => {
    const text = [
      '# Spec',
      '',
      '## Requirements',
      '',
      '- **FR-001**: The dashboard must show how many orders are pending.',
      '- **FR-002**: How many retries does the export allow?',
      '- **FR-003**: The report must list many orders.',
      '',
    ].join('\n')
    const r = run(text)
    expect(r.lang).toBe('en')
    expect(only(r, 'language.vague-quantifier').map((f) => [f.evidence[0]?.unitId, f.components.term])).toEqual([['FR-003', 'many']])
  })

  it('da la línea exacta del término dentro de un párrafo de varias líneas', () => {
    const text = '# Spec\n\nPrimera línea del párrafo.\nSegunda línea con un término vago: rápido.\n'
    const f = only(run(text), 'language.vague')[0]
    expect(f?.evidence[0]?.line).toBe(4)
    expect(f?.evidence[0]?.column).toBe(36)
  })
})
