import { describe, expect, it } from 'vitest'
import { analyze } from 'cotejo-core'
import { only, run } from '../helpers.js'

const DETAIL = 'structure.implementation-detail'
const EXCLUDES = 'structure.excludes-required'

const cherced = (body: string, excludes = '## No incluye\n\n- Pagos en línea.\n') => `# 060 — Exportar pedidos\n\n## Qué hace\n\nExporta los pedidos del día.\n\n${body}\n\n${excludes}`
const english = (body: string, excludes = '## Out of Scope\n\n- Online payments.\n') => `# 061 — Export orders\n\n## What it does\n\nIt exports the orders of the day for the support team.\n\n${body}\n\n${excludes}`

describe('detalle de implementación en la spec (structure.implementation-detail)', () => {
  it('marca en español una ruta con línea, un enlace a una línea, una tabla de archivos, un bloque de shell y un comando', () => {
    const text = cherced(
      [
        '## Requisitos',
        '',
        '- **FR-6001** El cambio vive en `lib/ai/port.ts:42` y no en otro lado.',
        '- **FR-6002** Se parece a [lo de la 047](https://github.com/o/r/blob/main/lib/a.ts#L10).',
        '- **FR-6003** Se valida con `npm run lint` antes de subir.',
        '',
        '| Archivo | Qué cambia |',
        '|---|---|',
        '| `lib/ai/port.ts` | El puerto |',
        '',
        '```bash',
        'npm run build',
        '```',
      ].join('\n'),
    )
    const r = run(text)
    expect(r.profile).toBe('cherced')
    const f = only(r, DETAIL)
    expect(f.map((x) => [x.components.kind, x.evidence[0]?.line])).toEqual([
      ['path-line', 9],
      ['path-line', 10],
      ['command', 11],
      ['file-table', 13],
      ['shell-block', 17],
    ])
    expect(f.every((x) => x.severity === 'note' && x.family === 'structure')).toBe(true)
    expect(f[0]?.why.es).toBe('La spec trae una ruta con número de línea («lib/ai/port.ts:42»): es detalle de implementación y va en el plan.')
    expect(f[0]?.why.en).toBe('The spec carries a file path with a line number («lib/ai/port.ts:42»): it is an implementation detail and belongs in the plan.')
  })

  it('marca en inglés una ruta con línea y columna, un bloque sh, un comando con «$» y una tabla de rutas', () => {
    const text = english(
      [
        '## Requirements',
        '',
        '- **FR-6101** The fix goes in src/app.ts:10:5 only.',
        '- **FR-6102** The team ships it with `$ git push origin main`.',
        '',
        '| Path | Purpose |',
        '|---|---|',
        '| `app/api/export/route.ts` | The endpoint |',
        '| `lib/export/csv.ts` | The writer |',
        '',
        '```sh',
        'curl -s localhost:3000/api/export',
        '```',
      ].join('\n'),
    )
    const r = run(text)
    expect(r.lang).toBe('en')
    expect(only(r, DETAIL).map((x) => x.components.kind)).toEqual(['path-line', 'command', 'file-table', 'shell-block'])
  })

  it('no marca horas, versiones, puertos, rutas sin línea, JSON, código que no es comando ni el cierre', () => {
    const text = cherced(
      [
        '## Requisitos',
        '',
        '- **FR-6001** El aviso sale a las 10:30 con Node 20.19 y la versión v1.2 en `http://localhost:3000`.',
        '- **FR-6002** El contrato vive en `content/ailab/route/stations.ts`, junto a `node_modules` y `npm`.',
        '- **FR-6003** El servidor de prueba responde en https://example.com:8080/estado.',
        '',
        '| Columna | Tipo |',
        '|---|---|',
        '| Node.js | 22 |',
        '| Next.js | 16 |',
        '',
        '```json',
        '{ "a": 1 }',
        '```',
        '',
        '```',
        '{ text, citations }',
        '```',
        '',
        '## Cómo quedó (29 de noviembre de 2026)',
        '',
        'Se probó con `npm test` y `lib/a.ts:3`.',
        '',
        '```bash',
        'npm run bench',
        '```',
      ].join('\n'),
    )
    expect(only(run(text), DETAIL)).toEqual([])
  })

  it('no corre sin un perfil reconocido, como en un plan o un README', () => {
    const r = run('# Notas\n\nPrimero `npm ci` y luego `lib/a.ts:3`.\n\n```bash\nnpm test\n```\n')
    expect(r.profile).toBeNull()
    expect(only(r, DETAIL)).toEqual([])
  })
})

describe('«No incluye» obligatorio y nunca vacío (structure.excludes-required)', () => {
  const body = '## Requisitos\n\n- **FR-6001** El operador DEBE exportar los pedidos del día.\n\n## Criterios de éxito\n\n- **SC-6001** La exportación tarda 5 s o menos.'

  it('avisa en cherced cuando falta, y la falta ya no sale como sección recomendada', () => {
    const r = run(cherced(body, ''))
    const f = only(r, EXCLUDES)
    expect(f.map((x) => [x.components.reason, x.severity, x.evidence[0]?.line])).toEqual([['missing', 'warning', 1]])
    expect(f[0]?.why.es).toBe('Falta la sección «No incluye»: la spec no dice qué deja fuera esta entrega, y lo que no se deja fuera por escrito termina dentro.')
    expect(only(r, 'structure.missing-section').map((x) => x.components.section)).not.toContain('No incluye')
  })

  it('avisa cuando está vacía, sin sumar la sección vacía genérica', () => {
    const r = run(cherced(body, '## No incluye\n\n## Preguntas abiertas\n\n- **P-6001**: ¿Separador? Por defecto: coma.\n'))
    expect(only(r, EXCLUDES).map((x) => [x.components.reason, x.components.section])).toEqual([['empty', 'No incluye']])
    expect(only(r, 'structure.empty-section')).toEqual([])
  })

  it('avisa cuando solo trae relleno, en español y en inglés', () => {
    const es = only(run(cherced(body, '## No incluye\n\n- Nada.\n')), EXCLUDES)
    expect(es.map((x) => [x.components.reason, x.components.detail])).toEqual([['placeholder', 'Nada.']])
    expect(es[0]?.why.es).toContain('La sección «No incluye» solo dice «Nada.»')
    const en = run(english('## Requirements\n\n- **FR-6101** The operator must export the orders.', '## Out of Scope\n\n- N/A\n'))
    expect(en.profile).toBe('cherced')
    expect(only(en, EXCLUDES).map((x) => [x.components.reason, x.components.detail])).toEqual([['placeholder', 'N/A']])
    expect(only(en, EXCLUDES)[0]?.why.en).toBe('The «Out of Scope» section only says «N/A»: the spec does not say what this delivery leaves out, and what is not ruled out in writing ends up in.')
  })

  it('avisa en inglés cuando falta', () => {
    const r = run(english('## Requirements\n\n- **FR-6101** The operator must export the orders.', ''))
    expect(only(r, EXCLUDES).map((x) => x.why.en)).toEqual(['The «Out of scope» section is missing: the spec does not say what this delivery leaves out, and what is not ruled out in writing ends up in.'])
  })

  it('no dice nada con contenido real, con un segundo «No incluye» vacío ni con un pendiente marcado aparte', () => {
    expect(only(run(cherced(body)), EXCLUDES)).toEqual([])
    const two = run(cherced(body, '## No incluye\n\n- Pagos en línea.\n\n## Fuera de alcance\n'))
    expect(only(two, EXCLUDES)).toEqual([])
    expect(only(two, 'structure.empty-section').map((x) => x.components.section)).toEqual(['Fuera de alcance'])
    const pending = run(cherced(body, '## No incluye\n\n- Por definir.\n'))
    expect(only(pending, EXCLUDES)).toEqual([])
    expect(only(pending, 'structure.pending-marker')).toHaveLength(1)
  })

  it('en breve no duplica la falta ni el vacío, que ya tienen su regla, y sí marca el relleno', () => {
    const brief = (excludes: string) =>
      `# Exportar\n\n## Problema\n\nSe copia a mano.\n\n## Incluye\n\n- Exportar a CSV.\n\n${excludes}## Requisitos\n\n- **R-1**: El back office DEBE exportar los pedidos.\n\n## Criterios\n\n- **C-1** (cubre R-1): Dado un día con pedidos, cuando el operador exporta, entonces recibe un CSV.\n`
    const empty = analyze({ text: brief('## No incluye\n\n'), profile: 'breve' })
    expect(only(empty, EXCLUDES)).toEqual([])
    expect(only(empty, 'structure.empty-excludes').map((x) => x.severity)).toEqual(['error'])
    const missing = analyze({ text: brief(''), profile: 'breve' })
    expect(only(missing, EXCLUDES)).toEqual([])
    expect(only(missing, 'structure.missing-section').filter((x) => x.components.section === 'No incluye').map((x) => x.severity)).toEqual(['warning'])
    const filler = analyze({ text: brief('## No incluye\n\n- Ninguno.\n\n'), profile: 'breve' })
    expect(only(filler, EXCLUDES).map((x) => [x.components.reason, x.severity])).toEqual([['placeholder', 'warning']])
  })

  it('no aplica al perfil speckit, cuya plantilla no trae la sección', () => {
    const r = run('# Feature Specification: Algo\n\n## User Scenarios & Testing\n\nTexto.\n\n## Requirements\n\n- **FR-001**: Algo.\n\n## Success Criteria\n\n- **SC-001**: Algo.\n')
    expect(r.profile).toBe('speckit')
    expect(only(r, EXCLUDES)).toEqual([])
  })
})
