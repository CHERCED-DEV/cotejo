import { describe, expect, it } from 'vitest'
import { only, run } from '../helpers.js'

const DETAIL = 'structure.implementation-detail'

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
