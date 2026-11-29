import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { main, type Io } from 'cotejo'

const SPEC = `# 099 — Spec de prueba

## Qué hace

Prueba la CLI.

## Requisitos

- **FR-9901** La sesión del vendedor en el carrito DEBE expirar tras 15 minutos de inactividad.
- **FR-9902** La sesión del vendedor en el carrito DEBE expirar tras 30 minutos de inactividad.
- **FR-9903** El reporte DEBE generarse de forma rápida, ver [el anexo](anexo.md) y [lo que falta](no-existe.md).

## Criterios de éxito

- **SC-9901** El reporte tarda 1 s o menos.

## No incluye

- Nada más.

## Preguntas abiertas

| ID | Pregunta | Por defecto |
|---|---|---|
| P-9901 | ¿Algo? | Sí |
`

let root: string
let outside: string

function io(cwd = root, extra: Partial<Io> = {}) {
  const out: string[] = []
  const err: string[] = []
  const value: Io = { cwd, stdout: (s) => out.push(s), stderr: (s) => err.push(s), now: () => new Date('2026-11-27T12:00:00Z'), env: { COTEJO_QUIEN: 'prueba', TZ: 'America/Bogota' }, ...extra }
  return { io: value, out: () => out.join(''), err: () => err.join('') }
}

beforeAll(() => {
  const base = mkdtempSync(join(tmpdir(), 'cotejo-cli-'))
  root = join(base, 'repo')
  outside = join(base, 'fuera')
  mkdirSync(join(root, 'specs'), { recursive: true })
  mkdirSync(outside, { recursive: true })
  writeFileSync(join(root, 'specs', 'spec.md'), SPEC)
  writeFileSync(join(root, 'specs', 'anexo.md'), '# Anexo\n')
  writeFileSync(join(outside, 'secreto.md'), '# Secreto\n\n- **FR-0001**: No se debe leer.\n')
  mkdirSync(join(root, 'reglas'))
  writeFileSync(join(root, 'reglas', 'mias.yml'), 'id: language.vague\nlevel: error\n')
  writeFileSync(join(root, 'reglas', 'es.yml'), 'lang: es\nvague:\n  - nada más\n')
})

afterAll(() => {
  rmSync(join(root, '..'), { recursive: true, force: true })
})

describe('cotejo analizar', () => {
  it('saca JSON por defecto con el reporte del núcleo y la ruta relativa a la raíz', async () => {
    const t = io()
    const code = await main(['analizar', 'specs/spec.md', '--falla-con', 'nunca'], t.io)
    expect(code).toBe(0)
    const report = JSON.parse(t.out())
    expect(report.schemaVersion).toBe(1)
    expect(report.profile).toBe('cherced')
    expect(report.findings[0].evidence[0].file).toBe('specs/spec.md')
    const rules = report.findings.map((f: { rule: string }) => f.rule)
    expect(rules).toContain('conflict.value')
    expect(rules).toContain('references.missing-file')
    const missing = report.findings.filter((f: { rule: string }) => f.rule === 'references.missing-file')
    expect(missing.map((f: { components: { ref: string } }) => f.components.ref)).toEqual(['no-existe.md'])
  })

  it('acepta el alias en inglés y las cuatro salidas', async () => {
    const sarif = io()
    expect(await main(['analyze', 'specs/spec.md', '--output', 'sarif', '--fail-on', 'never'], sarif.io)).toBe(0)
    expect(JSON.parse(sarif.out()).version).toBe('2.1.0')
    const md = io()
    await main(['analizar', 'specs/spec.md', '--salida', 'markdown', '--idioma', 'en', '--falla-con', 'nunca'], md.io)
    expect(md.out()).toContain('# Cotejo: report for specs/spec.md')
    const compact = io()
    await main(['analizar', 'specs/spec.md', '--salida', 'resumen', '--falla-con', 'nunca'], compact.io)
    expect(compact.out().split('\n')[0]).toContain('perfil cherced')
    expect(compact.out()).toMatch(/^E CT-0001 conflict\.value L9 FR-9901, L10 FR-9902/m)
  })

  it('devuelve 1 con hallazgos de la severidad pedida y 0 con --falla-con nunca', async () => {
    expect(await main(['analizar', 'specs/spec.md'], io().io)).toBe(1)
    expect(await main(['analizar', 'specs/spec.md', '--falla-con', 'nunca'], io().io)).toBe(0)
  })

  it('escribe la salida en un archivo dentro de la raíz', async () => {
    const t = io()
    await main(['analizar', 'specs/spec.md', '--salida', 'sarif', '--archivo', 'out/cotejo.sarif', '--falla-con', 'nunca'], t.io)
    expect(JSON.parse(readFileSync(join(root, 'out', 'cotejo.sarif'), 'utf8')).runs[0].results.length).toBeGreaterThan(0)
  })

  it('rechaza rutas fuera de la raíz, también para la salida y las reglas', async () => {
    for (const args of [
      ['analizar', join(outside, 'secreto.md')],
      ['analizar', '../fuera/secreto.md'],
      ['analizar', 'specs/spec.md', '--archivo', '../fuera/x.json'],
      ['analizar', 'specs/spec.md', '--reglas', '../fuera'],
    ]) {
      const t = io()
      expect(await main(args, t.io), args.join(' ')).toBe(2)
      expect(t.err()).toContain('fuera de la carpeta raíz')
      expect(t.out()).toBe('')
    }
  })

  it('rechaza un enlace simbólico que sale de la raíz', async () => {
    let made = true
    try {
      symlinkSync(join(outside, 'secreto.md'), join(root, 'specs', 'atajo.md'))
    } catch {
      made = false
    }
    if (!made) return
    const t = io()
    expect(await main(['analizar', 'specs/atajo.md'], t.io)).toBe(2)
    expect(t.err()).toContain('fuera de la carpeta raíz')
  })

  it('carga reglas y diccionarios propios en YAML', async () => {
    const t = io()
    await main(['analizar', 'specs/spec.md', '--reglas', 'reglas', '--falla-con', 'nunca'], t.io)
    const vague = JSON.parse(t.out()).findings.filter((f: { rule: string }) => f.rule === 'language.vague')
    expect(vague.map((f: { components: { term: string }; severity: string }) => [f.components.term, f.severity])).toEqual([
      ['rápida', 'error'],
      ['Nada más', 'error'],
    ])
  })

  it('responde --version y la ayuda, y falla con un comando o perfil desconocido', async () => {
    const v = io()
    expect(await main(['--version'], v.io)).toBe(0)
    expect(v.out()).toMatch(/^\d+\.\d+\.\d+\n$/)
    const h = io()
    expect(await main(['ayuda'], h.io)).toBe(0)
    expect(h.out()).toContain('cotejo analizar')
    expect(await main(['nada'], io().io)).toBe(2)
    expect(await main(['analizar', 'specs/spec.md', '--perfil', 'otro'], io().io)).toBe(2)
  })
})

describe('cotejo linea-base', () => {
  it('crea la línea base, y las corridas siguientes muestran solo lo nuevo', async () => {
    const c = io()
    expect(await main(['linea-base', 'crear', 'specs/spec.md'], c.io)).toBe(0)
    const file = JSON.parse(readFileSync(join(root, '.cotejo-baseline.json'), 'utf8'))
    expect(file.schemaVersion).toBe(1)
    expect(file.entries[0]).toMatchObject({ status: 'aceptado', by: 'prueba', at: '2026-11-27' })
    const again = io()
    expect(await main(['analizar', 'specs/spec.md'], again.io)).toBe(0)
    expect(JSON.parse(again.out()).findings).toEqual([])
    expect(again.err()).toContain('línea base')
    writeFileSync(join(root, 'specs', 'spec.md'), `${SPEC}\n- **FR-9904** El sistema DEBE responder y/o reintentar.\n`)
    const next = io()
    await main(['analizar', 'specs/spec.md', '--falla-con', 'nunca'], next.io)
    expect(JSON.parse(next.out()).findings.map((f: { rule: string }) => f.rule)).toEqual(['language.and-or'])
    writeFileSync(join(root, 'specs', 'spec.md'), SPEC)
    rmSync(join(root, '.cotejo-baseline.json'))
  })

  it('acepta y descarta hallazgos por huella o id, con quién, cuándo y por qué', async () => {
    const r = io()
    await main(['analizar', 'specs/spec.md', '--falla-con', 'nunca'], r.io)
    const findings = JSON.parse(r.out()).findings as Array<{ id: string; fingerprint: string; rule: string }>
    const first = findings[0] as { fingerprint: string }
    await main(['linea-base', 'descartar', 'specs/spec.md', first.fingerprint.slice(0, 12), '--motivo', 'aplica a otro canal'], io().io)
    await main(['linea-base', 'aceptar', 'specs/spec.md', 'CT-0002', '--quien', 'líder'], io().io)
    const list = io()
    await main(['linea-base', 'listar'], list.io)
    expect(list.out()).toContain('descartado')
    expect(list.out()).toContain('aplica a otro canal')
    expect(list.out()).toContain('líder')
    const after = io()
    await main(['analizar', 'specs/spec.md', '--falla-con', 'nunca'], after.io)
    expect(JSON.parse(after.out()).findings).toHaveLength(findings.length - 2)
    rmSync(join(root, '.cotejo-baseline.json'))
  })
})

describe('cotejo analizar --repo e indexar (capa C4)', () => {
  it('marca como posiblemente implementado lo que el repo ya tiene, y respeta .gitignore', async () => {
    mkdirSync(join(root, 'app', 'feed'), { recursive: true })
    mkdirSync(join(root, 'app', 'privado'), { recursive: true })
    writeFileSync(join(root, 'app', 'feed', 'rss.ts'), 'export function buildRssFeed(posts) { return posts }\n')
    writeFileSync(join(root, 'app', 'privado', 'secreto.ts'), 'export const carritoDeComprasSecreto = 1\n')
    writeFileSync(join(root, '.gitignore'), '**/privado/\n')
    writeFileSync(join(root, 'specs', 'traza.md'), '# 098 — Traza\n\n## Requisitos\n\n- **FR-9801** El blog DEBE publicar un feed RSS.\n- **FR-9802** El visitante DEBE tener un carrito de compras secreto.\n')
    const t = io()
    expect(await main(['analizar', 'specs/traza.md', '--repo', '.', '--falla-con', 'nunca'], t.io)).toBe(0)
    const report = JSON.parse(t.out())
    const trace = report.findings.filter((f: { rule: string }) => f.rule === 'trace.possibly-implemented')
    expect(trace.map((f: { evidence: Array<{ unitId: string }> }) => f.evidence[0]?.unitId)).toEqual(['FR-9801'])
    expect(trace[0].components.files).toContain('app/feed/rss.ts')
    expect(trace[0].layers).toEqual(['C4'])
    expect(typeof report.timingsMs.C4).toBe('number')
    const idx = io()
    expect(await main(['indexar', '--repo', '.', '--archivo', 'out/indice.json'], idx.io)).toBe(0)
    const index = JSON.parse(readFileSync(join(root, 'out', 'indice.json'), 'utf8'))
    expect(index.generatedAt).toBe('2026-11-27')
    expect(index.files.map((f: { path: string }) => f.path)).not.toContain('app/privado/secreto.ts')
    const viaIndex = io()
    await main(['analizar', 'specs/traza.md', '--indice', 'out/indice.json', '--falla-con', 'nunca'], viaIndex.io)
    expect(JSON.parse(viaIndex.out()).findings.filter((f: { rule: string }) => f.rule === 'trace.possibly-implemented')).toHaveLength(1)
    rmSync(join(root, '.gitignore'))
  })

  it('indexar y la línea base fechan con el día local de quien corre, no con el de UTC', async () => {
    const night = new Date('2026-11-28T03:30:00Z')
    const at = (tz: string) => io(root, { now: () => night, env: { COTEJO_QUIEN: 'prueba', TZ: tz } })
    expect(await main(['indexar', '--repo', 'specs', '--archivo', 'out/bogota.json'], at('America/Bogota').io)).toBe(0)
    expect(JSON.parse(readFileSync(join(root, 'out', 'bogota.json'), 'utf8')).generatedAt).toBe('2026-11-27')
    expect(await main(['indexar', '--repo', 'specs', '--archivo', 'out/tokio.json'], at('Asia/Tokyo').io)).toBe(0)
    expect(JSON.parse(readFileSync(join(root, 'out', 'tokio.json'), 'utf8')).generatedAt).toBe('2026-11-28')
    expect(await main(['linea-base', 'crear', 'specs/spec.md', '--linea-base', 'out/base.json'], at('America/Bogota').io)).toBe(0)
    const entries = JSON.parse(readFileSync(join(root, 'out', 'base.json'), 'utf8')).entries as Array<{ at: string }>
    expect(entries.length).toBeGreaterThan(0)
    expect(new Set(entries.map((e) => e.at))).toEqual(new Set(['2026-11-27']))
  })

  it('rechaza --repo fuera de la raíz', async () => {
    const t = io()
    expect(await main(['analizar', 'specs/spec.md', '--repo', '../fuera'], t.io)).toBe(2)
  })
})

describe('cotejo analizar --semantica', () => {
  it('no baja nada: sin carpeta de modelos o sin el motor instalado, falla con un mensaje claro', async () => {
    const sin = io()
    expect(await main(['analizar', 'specs/spec.md', '--semantica'], sin.io)).toBe(2)
    expect(sin.err()).toContain('--modelos')
    mkdirSync(join(root, 'modelos-vacios'), { recursive: true })
    const vacio = io()
    expect(await main(['analizar', 'specs/spec.md', '--semantica', '--modelos', join(root, 'modelos-vacios')], vacio.io)).toBe(2)
    expect(vacio.err()).toMatch(/@huggingface\/transformers|modelos/)
  })
})
