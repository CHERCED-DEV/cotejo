import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const here = fileURLToPath(new URL('.', import.meta.url))
const bin = join(here, '..', 'dist', 'bin.js')
const sample = join(here, '..', '..', '..', 'action', 'fixtures', 'spec-de-prueba.md')

const MUESTRA = `# 099 — Muestra

## Qué hace

Prueba el MCP.

## Requisitos

- **FR-9901** La sesión del vendedor en el carrito DEBE expirar tras 15 minutos de inactividad.
- **FR-9902** La sesión del vendedor en el carrito DEBE expirar tras 30 minutos de inactividad.
- **FR-9903** El reporte DEBE generarse de forma rápida.
`

let base: string
let root: string
let client: Client

type ToolResult = { content: Array<{ type: string; text?: string }>; isError?: boolean }
const textOf = (r: ToolResult) => r.content.map((c) => c.text ?? '').join('')

beforeAll(async () => {
  base = mkdtempSync(join(tmpdir(), 'cotejo-mcp-'))
  root = join(base, 'raiz')
  mkdirSync(join(root, 'specs'), { recursive: true })
  copyFileSync(sample, join(root, 'specs', 'limpia.md'))
  writeFileSync(join(root, 'specs', 'spec.md'), MUESTRA)
  writeFileSync(join(base, 'fuera.md'), '# Fuera\n\n- **FR-0001**: Secreto.\n')
  client = new Client({ name: 'prueba', version: '0.0.0' })
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [bin, '--raiz', root], stderr: 'pipe' }))
})

afterAll(async () => {
  await client?.close()
  rmSync(base, { recursive: true, force: true })
})

describe('servidor MCP de Cotejo por stdio', () => {
  it('expone cotejo_analizar y cotejo_resumen, de solo lectura', async () => {
    const { tools } = await client.listTools()
    expect(tools.map((t) => t.name).sort()).toEqual(['cotejo_analizar', 'cotejo_resumen'])
    for (const t of tools) {
      expect(t.annotations?.readOnlyHint).toBe(true)
      expect(t.annotations?.openWorldHint).toBe(false)
      expect(Object.keys((t.inputSchema as { properties: Record<string, unknown> }).properties)).toContain('ruta')
    }
  })

  it('cotejo_resumen devuelve el resumen compacto de la muestra', async () => {
    const r = (await client.callTool({ name: 'cotejo_resumen', arguments: { ruta: 'specs/spec.md' } })) as ToolResult
    expect(r.isError).toBeFalsy()
    const lines = textOf(r).trimEnd().split('\n')
    expect(lines[0]).toMatch(/^cotejo \d+\.\d+\.\d+ · specs\/spec\.md · perfil cherced/)
    expect(lines[1]).toMatch(/^E CT-0001 conflict\.value L9 FR-9901, L10 FR-9902/)
    const clean = (await client.callTool({ name: 'cotejo_resumen', arguments: { ruta: 'specs/limpia.md' } })) as ToolResult
    expect(textOf(clean)).toMatch(/E 0 · W 0 · N 0/)
  })

  it('cotejo_analizar devuelve el JSON del núcleo, y también Markdown o SARIF', async () => {
    const json = (await client.callTool({ name: 'cotejo_analizar', arguments: { ruta: 'specs/spec.md' } })) as ToolResult
    const report = JSON.parse(textOf(json))
    expect(report.schemaVersion).toBe(1)
    expect(report.tool.name).toBe('cotejo')
    const md = (await client.callTool({ name: 'cotejo_analizar', arguments: { ruta: 'specs/spec.md', salida: 'markdown', idioma: 'en' } })) as ToolResult
    expect(textOf(md)).toContain('# Cotejo: report for specs/spec.md')
    const sarif = (await client.callTool({ name: 'cotejo_analizar', arguments: { ruta: 'specs/spec.md', salida: 'sarif' } })) as ToolResult
    expect(JSON.parse(textOf(sarif)).version).toBe('2.1.0')
  })

  it('rechaza archivos fuera de la carpeta raíz, relativos o absolutos', async () => {
    for (const ruta of ['../fuera.md', join(base, 'fuera.md'), 'specs/../../fuera.md']) {
      const r = (await client.callTool({ name: 'cotejo_resumen', arguments: { ruta } })) as ToolResult
      expect(r.isError, ruta).toBe(true)
      expect(textOf(r)).toContain('fuera de la carpeta raíz')
      expect(textOf(r)).not.toContain('Secreto')
    }
  })

  it('no escribe nada en la carpeta raíz', async () => {
    const before = readdirSync(root, { recursive: true }).map(String).sort()
    await client.callTool({ name: 'cotejo_analizar', arguments: { ruta: 'specs/spec.md' } })
    await client.callTool({ name: 'cotejo_resumen', arguments: { ruta: 'specs/no-existe.md' } })
    expect(readdirSync(root, { recursive: true }).map(String).sort()).toEqual(before)
  })
})
