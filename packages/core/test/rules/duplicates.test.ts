import { describe, expect, it } from 'vitest'
import { only, reqs, run } from '../helpers.js'

describe('duplicados', () => {
  it('encuentra duplicados exactos por el texto normalizado (mayúsculas, tildes y puntuación)', () => {
    const r = run(reqs(['El comprador DEBE poder descargar la factura en PDF.', 'El comprador debe poder descargar la factura en PDF', 'El vendedor DEBE poder ver el pedido.']))
    const f = only(r, 'duplicates.exact')
    expect(f).toHaveLength(1)
    expect(f[0]?.severity).toBe('warning')
    expect(f[0]?.evidence.map((e) => e.unitId)).toEqual(['FR-0001', 'FR-0002'])
    expect(f[0]?.score).toBe(1)
  })

  it('baja a nota los duplicados sin ID', () => {
    const text = '# Spec\n\n## Criterios de aceptación\n\n1. Dado un pedido, cuando se anula, entonces se avisa al comprador.\n2. Dado un pedido, cuando se anula, entonces se avisa al comprador.\n'
    const f = only(run(text), 'duplicates.exact')
    expect(f).toHaveLength(1)
    expect(f[0]?.severity).toBe('note')
  })

  it('encuentra casi duplicados por shingles de 5 caracteres con Jaccard de 0,9 o más', () => {
    const r = run(
      reqs([
        'El sistema DEBE permitir que el supervisor pueda reasignar el ticket de soporte a otro operador del mismo equipo dentro del horario hábil de la sede principal.',
        'El sistema DEBE permitir que el supervisor pueda re-asignar el ticket de soporte a otro operador del mismo equipo dentro del horario hábil de la sede principal.',
        'El sistema DEBE permitir que el auditor pueda exportar el registro de auditoría.',
      ]),
    )
    const f = only(r, 'duplicates.near-exact')
    expect(f).toHaveLength(1)
    expect(Number(f[0]?.components.jaccard)).toBeGreaterThanOrEqual(0.9)
    expect(f[0]?.evidence.map((e) => e.unitId)).toEqual(['FR-0001', 'FR-0002'])
  })

  it('cuando el par es una contradicción de valor, esa manda y el casi duplicado no sale (2 s frente a 2500 ms)', () => {
    const r = run(reqs(['La pasarela DEBE autorizar cada pago con tarjeta en 2 s.', 'La pasarela DEBE autorizar cada pago con tarjeta en 2500 ms.']))
    const value = only(r, 'conflict.value')
    expect(value).toHaveLength(1)
    expect(value[0]?.evidence.map((e) => e.unitId)).toEqual(['FR-0001', 'FR-0002'])
    expect(only(r, 'duplicates.near-exact')).toEqual([])
  })

  it('no llama casi duplicado a lo que solo cambia de número, de ID o de negación', () => {
    const r = run(
      reqs([
        'La sesión del vendedor en el carrito DEBE expirar tras 15 minutos de inactividad.',
        'La sesión del vendedor en el carrito DEBE expirar tras 30 minutos de inactividad.',
        'El sistema DEBE permitir que el comprador pueda anular la factura desde el portal web.',
        'El sistema NO DEBE permitir que el comprador pueda anular la factura desde el portal web.',
      ]),
    )
    expect(only(r, 'duplicates.near-exact')).toEqual([])
    expect(only(r, 'conflict.value')).toHaveLength(1)
    expect(only(r, 'conflict.polarity')).toHaveLength(1)
  })
})
