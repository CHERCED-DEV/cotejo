import { describe, expect, it } from 'vitest'
import { only, run } from '../helpers.js'

const GLOSSARY = `# Spec

## Glosario

- **Comprador**: Persona que compra.
- **Back office**: Aplicación interna.
- **Punto de recogida**: Término que nadie usa.

## Acrónimos

- **SKU**: Unidad de inventario.
- **SLA**: Acuerdo de nivel de servicio.

## Requisitos

- **FR-0001**: El comprador DEBE ver su SKU en el backoffice.
- **FR-0002**: El operador DEBE registrar el pedido en el WMS según el ERP (Enterprise Resource Planning).
- **FR-0003**: El comprador DEBE exportar la API en CSV y JSON.
`

describe('glosario', () => {
  it('marca acrónimos sin definir, con todas sus apariciones', () => {
    const f = only(run(GLOSSARY), 'glossary.undefined-acronym')
    expect(f.map((x) => x.components.acronym)).toEqual(['WMS'])
    expect(f[0]?.evidence[0]?.unitId).toBe('FR-0002')
  })

  it('acepta acrónimos definidos en línea, conocidos (API, CSV, JSON) y los modales en mayúscula', () => {
    const f = only(run(GLOSSARY), 'glossary.undefined-acronym').map((x) => x.components.acronym)
    for (const a of ['ERP', 'API', 'CSV', 'JSON', 'DEBE', 'SKU']) expect(f).not.toContain(a)
  })

  it('marca términos y acrónimos definidos y no usados por separado', () => {
    const r = run(GLOSSARY)
    expect(only(r, 'glossary.unused-term').map((x) => x.components.term)).toEqual(['Punto de recogida'])
    expect(only(r, 'glossary.unused-acronym').map((x) => x.components.term)).toEqual(['SLA'])
  })

  it('marca variantes del mismo término', () => {
    const f = only(run(GLOSSARY), 'glossary.term-variant')
    expect(f.map((x) => x.components.term)).toEqual(['Back office'])
    expect(f[0]?.components.variants).toBe('backoffice')
  })
})

describe('estructura y perfiles', () => {
  it('el perfil speckit pide sus secciones obligatorias', () => {
    const text = '# Feature Specification: Algo\n\n## User Scenarios & Testing *(mandatory)*\n\nTexto.\n\n## Requirements *(mandatory)*\n\n- **FR-001**: Algo.\n'
    const r = run(text)
    expect(r.profile).toBe('speckit')
    const missing = only(r, 'structure.missing-section')
    expect(missing.filter((f) => f.severity === 'warning').map((f) => f.components.section)).toEqual(['Criterios de éxito'])
  })

  it('el perfil cherced no pide la plantilla completa de Spec Kit', () => {
    const text = '# 047 — Algo\n\n## Qué hace\n\nTexto.\n\n## Requisitos\n\n- **FR-4701** Algo.\n\n## Criterios de éxito\n\n- **SC-4701** Algo.\n\n## No incluye\n\n- Nada más.\n\n## Preguntas abiertas\n\n| ID | Pregunta | Por defecto |\n|---|---|---|\n| P-4701 | ¿Algo? | Sí |\n'
    const r = run(text)
    expect(r.profile).toBe('cherced')
    expect(only(r, 'structure.missing-section')).toEqual([])
  })

  it('marca secciones vacías y marcadores pendientes, pero no «todo» en minúscula ni marcas en código', () => {
    const text = '# 047 — Algo\n\n## Qué hace\n\n## Requisitos\n\n- **FR-4701** Revisar todo el flujo. TODO: definir el tope.\n- **FR-4702** La regla busca `[NEEDS CLARIFICATION]` en el texto.\n- **FR-4703** El límite queda [NEEDS CLARIFICATION: ¿cuántos?].\n'
    const r = run(text)
    expect(only(r, 'structure.empty-section').map((f) => f.components.section)).toEqual(['Qué hace'])
    expect(only(r, 'structure.pending-marker').map((f) => f.components.marker)).toEqual(['TODO'])
    expect(only(r, 'structure.needs-clarification').map((f) => f.evidence[0]?.unitId)).toEqual(['FR-4703'])
  })

  it('sin plantilla reconocida no aplica reglas de estructura de perfil', () => {
    const r = run('# Notas\n\n## Vacía\n\n## Otra\n\nTexto.\n')
    expect(r.profile).toBeNull()
    expect(only(r, 'structure.empty-section')).toEqual([])
    expect(only(r, 'structure.missing-section')).toEqual([])
  })
})
