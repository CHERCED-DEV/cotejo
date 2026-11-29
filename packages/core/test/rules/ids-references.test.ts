import { describe, expect, it } from 'vitest'
import { only, run } from '../helpers.js'

describe('IDs', () => {
  it('marca IDs repetidos con las dos definiciones', () => {
    const text = '# Spec\n\n## Requisitos\n\n- **FR-0001**: El comprador DEBE ver la factura.\n- **FR-0002**: El vendedor DEBE ver el pedido.\n- **FR-0001**: El auditor DEBE ver el registro.\n'
    const f = only(run(text), 'ids.duplicate')
    expect(f).toHaveLength(1)
    expect(f[0]?.components).toMatchObject({ id: 'FR-0001', definitions: 2 })
    expect(f[0]?.evidence.map((e) => e.line)).toEqual([5, 7])
  })

  it('reconoce IDs en tablas, listas con casilla y negritas', () => {
    const text = [
      '# Spec',
      '',
      '| ID | Meta |',
      '|---|---|',
      '| SC-0101 | Tarda 1 s o menos |',
      '| SC-0101 | Tarda 2 s o menos |',
      '',
      '- [ ] T0101 Escribir la prueba',
      '- [ ] T0101 Escribir la otra prueba',
      '',
    ].join('\n')
    expect(only(run(text), 'ids.duplicate').map((f) => f.components.id).sort()).toEqual(['SC-0101', 'T0101'])
  })

  it('una tabla de trazabilidad que repite IDs ya definidos los menciona, no los define', () => {
    const text = [
      '# Spec',
      '',
      '## Requisitos',
      '',
      '- **FR-0001**: El comprador DEBE ver la factura.',
      '- **FR-0002**: El vendedor DEBE ver el pedido.',
      '',
      '## Trazabilidad',
      '',
      '| Requisito | Criterio | Estado |',
      '|---|---|---|',
      '| FR-0001 | SC-0001 | Hecho |',
      '| FR-0001 | SC-0002 | Hecho |',
      '| FR-0002 | SC-0003 | Pendiente |',
      '| FR-0009 | SC-0004 | Pendiente |',
      '',
    ].join('\n')
    const r = run(text)
    expect(only(r, 'ids.duplicate')).toEqual([])
    const unknown = only(r, 'references.unknown-id')
    expect(unknown.map((f) => [f.components.ref, f.evidence[0]?.line])).toEqual([['FR-0009', 15]])
  })

  it('no toma por definición una mención al inicio de un ítem numerado', () => {
    const text = '# Tareas\n\n- [ ] T0101 Escribir la prueba\n\n## Orden\n\n1. T0101 (la prueba) antes de todo.\n'
    expect(only(run(text), 'ids.duplicate')).toEqual([])
  })

  it('marca el ancho inconsistente de los IDs rellenados con ceros', () => {
    const text = '# Spec\n\n- **FR-001**: Uno.\n- **FR-002**: Dos.\n- **FR-03**: Tres.\n'
    expect(only(run(text), 'ids.format').map((f) => f.components.id)).toEqual(['FR-03'])
  })
})

describe('referencias', () => {
  it('marca IDs citados que no existen, solo para prefijos definidos en el documento', () => {
    const text = '# Spec\n\n- **FR-0001**: El comprador DEBE ver la factura (ver FR-0099).\n- **FR-0002**: Usa UTF-8 y SHA-256 (relacionado con FR-0001).\n'
    const f = only(run(text), 'references.unknown-id')
    expect(f.map((x) => [x.evidence[0]?.unitId, x.components.ref])).toEqual([['FR-0001', 'FR-0099']])
    expect(f[0]?.severity).toBe('error')
  })

  it('no marca citas a otra spec cuando los IDs propios comparten familia (estilo de CHERCED-WORLD)', () => {
    const text = '# 047 — Prueba\n\n## Requisitos\n\n- **FR-4701** Uno, como pide FR-4101.\n- **FR-4702** Dos, ver FR-4703.\n'
    const f = only(run(text), 'references.unknown-id')
    expect(f.map((x) => x.components.ref)).toEqual(['FR-4703'])
  })

  it('valida anclas contra los títulos, con y sin tildes, y contra anclas explícitas', () => {
    const text = [
      '# Spec',
      '',
      '## Módulo 1: Compradores',
      '',
      'Ver [arriba](#módulo-1-compradores), [sin tildes](#modulo-1-compradores) y [ancla](#mi-ancla).',
      '',
      '<a id="mi-ancla"></a>',
      '',
      'Ver [roto](#modulo-99-cierres).',
      '',
    ].join('\n')
    const f = only(run(text), 'references.broken-anchor')
    expect(f.map((x) => x.components.ref)).toEqual(['#modulo-99-cierres'])
    expect(f[0]?.evidence[0]?.line).toBe(9)
  })

  it('no ve IDs dentro de código', () => {
    const text = '# Spec\n\n- **FR-0001**: El formato es `FR-NNNN`, por ejemplo `FR-0042`.\n'
    expect(only(run(text), 'references.unknown-id')).toEqual([])
  })
})
