import { spawnSync } from 'node:child_process'
import dns from 'node:dns'
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { analyze, canonicalJson, reportHash } from 'cotejo-core'

const here = fileURLToPath(new URL('.', import.meta.url))
const srcDir = join(here, '..', 'src')
const distIndex = join(here, '..', 'dist', 'index.js')

const SPEC = `# Especificación de prueba

## Requisitos funcionales

- **FR-0001**: La sesión del vendedor en el carrito DEBE expirar tras 15 minutos de inactividad.
- **FR-0002**: La sesión del vendedor en el carrito DEBE expirar tras 30 minutos de inactividad.
- **FR-0003**: El sistema DEBE permitir que el comprador pueda anular la factura desde el portal web.
- **FR-0004**: El sistema NO DEBE permitir que el comprador pueda anular la factura desde el portal web.
- **FR-0005**: El reporte DEBE generarse de forma rápida según el estándar WMS (ver FR-9999).
`

type Blocked = { calls: string[]; restore: () => void }

function blockNetwork(): Blocked {
  const calls: string[] = []
  const g = globalThis as Record<string, unknown>
  const saved = { fetch: g.fetch, WebSocket: g.WebSocket, connect: net.Socket.prototype.connect, lookup: dns.lookup, httpRequest: http.request, httpsRequest: https.request }
  const deny = (name: string) => () => {
    calls.push(name)
    throw new Error(`red bloqueada: ${name}`)
  }
  g.fetch = deny('fetch')
  g.WebSocket = deny('WebSocket')
  net.Socket.prototype.connect = deny('net.connect') as typeof net.Socket.prototype.connect
  ;(dns as { lookup: unknown }).lookup = deny('dns.lookup')
  ;(http as { request: unknown }).request = deny('http.request')
  ;(https as { request: unknown }).request = deny('https.request')
  return {
    calls,
    restore() {
      g.fetch = saved.fetch
      g.WebSocket = saved.WebSocket
      net.Socket.prototype.connect = saved.connect
      ;(dns as { lookup: unknown }).lookup = saved.lookup
      ;(http as { request: unknown }).request = saved.httpRequest
      ;(https as { request: unknown }).request = saved.httpsRequest
    },
  }
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? sourceFiles(p) : p.endsWith('.ts') ? [p] : []
  })
}

describe('reproducibilidad y cero red', () => {
  let blocked: Blocked
  beforeEach(() => {
    blocked = blockNetwork()
  })
  afterEach(() => {
    blocked.restore()
  })

  it('analiza con la red bloqueada y no intenta ninguna conexión', () => {
    const r = analyze({ text: SPEC, path: 'spec.md' })
    expect(r.findings.length).toBeGreaterThan(3)
    expect(blocked.calls).toEqual([])
  })

  it('dos corridas seguidas dan el mismo sha256 y el mismo JSON sin los tiempos', () => {
    const a = analyze({ text: SPEC, path: 'spec.md' })
    const b = analyze({ text: SPEC, path: 'spec.md' })
    expect(reportHash(a)).toBe(reportHash(b))
    const strip = (r: typeof a) => canonicalJson({ ...r, timingsMs: null })
    expect(strip(a)).toBe(strip(b))
    expect(blocked.calls).toEqual([])
  })

  it('otro proceso de Node da el mismo hash', () => {
    blocked.restore()
    const local = reportHash(analyze({ text: SPEC, path: 'spec.md' }))
    const script = `import(${JSON.stringify(pathToFileURL(distIndex).href)}).then((m) => { process.stdout.write(m.reportHash(m.analyze({ text: process.env.COTEJO_SPEC, path: 'spec.md' }))) })`
    const r = spawnSync(process.execPath, ['-e', script], { encoding: 'utf8', env: { ...process.env, COTEJO_SPEC: SPEC } })
    expect(r.status, r.stderr).toBe(0)
    expect(r.stdout).toBe(local)
    blocked = blockNetwork()
  })

  it('el núcleo no importa módulos de Node ni usa APIs de red, de archivos o de reloj en el resultado', () => {
    for (const file of sourceFiles(srcDir)) {
      const code = readFileSync(file, 'utf8')
      const imports = [...code.matchAll(/^\s*(?:import|export)[^'"]*from\s+['"]([^'"]+)['"]/gm)].map((m) => m[1] as string)
      for (const spec of imports) expect(spec.startsWith('./') || spec.startsWith('../'), `${file}: ${spec}`).toBe(true)
      expect(code, file).not.toMatch(/\b(?:fetch|XMLHttpRequest|WebSocket|require|process|Buffer|__dirname)\s*[.(]/)
      expect(code, file).not.toMatch(/\bDate\b/)
    }
  })
})
