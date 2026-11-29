import { describe, expect, it } from 'vitest'
import { only, reqs, run } from '../helpers.js'

describe('contradicción de valor (frase enmascarada)', () => {
  it('marca la misma frase con otro número y anota las dos líneas', () => {
    const r = run(
      reqs([
        'La sesión del vendedor en el carrito DEBE expirar tras 15 minutos de inactividad.',
        'El comprador DEBE poder ver la factura.',
        'La sesión del vendedor en el carrito DEBE expirar tras 30 minutos de inactividad.',
      ]),
    )
    const f = only(r, 'conflict.value')
    expect(f).toHaveLength(1)
    expect(f[0]?.severity).toBe('error')
    expect(f[0]?.score).toBe(0.95)
    expect(f[0]?.evidence.map((e) => e.unitId)).toEqual(['FR-0001', 'FR-0003'])
    expect(f[0]?.evidence.map((e) => e.line)).toEqual([5, 7])
    expect(String(f[0]?.components.values)).toContain('15 minutos')
    expect(String(f[0]?.components.maskedPhrase)).toContain('#time')
  })

  it('normaliza unidades antes de comparar: 15 min y 900 s no se contradicen, pero se anota la mezcla', () => {
    const r = run(reqs(['La sesión del vendedor DEBE expirar tras 15 min de inactividad.', 'La sesión del vendedor DEBE expirar tras 900 s de inactividad.']))
    expect(only(r, 'conflict.value')).toEqual([])
    expect(only(r, 'numbers.mixed-units')).toHaveLength(1)
  })

  it('no confunde IDs ni años con cantidades', () => {
    const r = run(
      reqs([
        'Dado que el comprador tiene permisos, cuando ejecuta la acción de FR-0012, entonces se registra el evento.',
        'Dado que el comprador tiene permisos, cuando ejecuta la acción de FR-0013, entonces se registra el evento.',
        'El informe anual de ventas DEBE publicarse en 2026 para todos los vendedores.',
        'El informe anual de ventas DEBE publicarse en 2027 para todos los vendedores.',
      ]),
    )
    expect(only(r, 'conflict.value')).toEqual([])
  })

  it('lee números en español y en inglés: 10.000 es diez mil en una spec en español', () => {
    const r = run(reqs(['La exportación DEBE admitir hasta 10.000 filas por archivo de pedidos.', 'La exportación DEBE admitir hasta 10000 filas por archivo de pedidos.']))
    expect(only(r, 'conflict.value')).toEqual([])
  })
})

describe('polaridad opuesta', () => {
  it('marca las mismas palabras con y sin negación', () => {
    const r = run(
      reqs([
        'El sistema DEBE permitir que el comprador pueda anular la factura desde el portal web.',
        'El comprador NO DEBE poder anular la factura desde el portal web.',
      ]),
    )
    const f = only(r, 'conflict.polarity')
    expect(f).toHaveLength(1)
    expect(f[0]?.severity).toBe('error')
    expect(f[0]?.components.negatedUnits).toBe('FR-0002')
    expect(f[0]?.evidence.map((e) => e.unitId)).toEqual(['FR-0001', 'FR-0002'])
  })

  it('no marca frases con palabras de contenido distintas', () => {
    const r = run(reqs(['El comprador DEBE poder anular la factura.', 'El comprador NO DEBE poder anular el pedido.']))
    expect(only(r, 'conflict.polarity')).toEqual([])
  })

  it('funciona en inglés', () => {
    const text = ['# Spec', '', '## Requirements', '', '- **FR-001**: The buyer must be able to cancel the invoice from the web portal.', '- **FR-002**: The buyer must not cancel the invoice from the web portal.', ''].join('\n')
    expect(only(run(text), 'conflict.polarity')).toHaveLength(1)
  })
})

describe('números sin unidad', () => {
  it('marca un número sin unidad junto a una magnitud con dimensión', () => {
    const r = run(reqs(['El tiempo de respuesta al consultar la factura DEBE ser menor a 300.', 'El tiempo de respuesta DEBE ser menor a 300 ms en el percentil 95.']))
    const f = only(r, 'numbers.unitless-dimension')
    expect(f.map((x) => [x.evidence[0]?.unitId, x.components.number])).toEqual([['FR-0001', '300']])
  })

  it('marca «800 per query» en inglés igual que «800 por consulta» en español', () => {
    const es = run(reqs(['El tiempo de respuesta de la búsqueda DEBE ser de 800 por consulta.']))
    const en = run(['# Spec', '', '## Requirements', '', '- **FR-001**: The search response time must be 800 per query.', ''].join('\n'))
    expect([es.lang, en.lang]).toEqual(['es', 'en'])
    expect(only(es, 'numbers.unitless-dimension').map((f) => f.components.number)).toEqual(['800'])
    expect(only(en, 'numbers.unitless-dimension').map((f) => [f.evidence[0]?.unitId, f.components.number])).toEqual([['FR-001', '800']])
  })

  it('no marca conteos con sustantivo ni rangos con unidad al final', () => {
    const r = run(reqs(['El tiempo de espera DEBE permitir 3 reintentos.', 'La ventana de mantenimiento DEBE durar de 5 a 10 minutos.']))
    expect(only(r, 'numbers.unitless-dimension')).toEqual([])
  })
})
