import { describe, expect, it } from 'vitest'
import { DEFAULT_RULES } from 'cotejo-core'
import { bridgeTerms, buildIndex, classify, loadIndex, possiblyImplemented, splitCode, traceFindings, type RepoFile } from 'cotejo-trace'

const FILES: RepoFile[] = [
  { path: 'components/shell/ThemeToggle.tsx', text: 'export function ThemeToggle() { const [dark, setDark] = useTheme(); return <button onClick={() => setDark(!dark)} /> }' },
  { path: 'app/[lang]/feed.xml/rss.ts', text: 'export function buildRss(posts) { return posts.map((p) => `<item>${p.title}</item>`) }' },
  { path: 'lib/payments/checkout.ts', text: 'export async function checkout(card) { return charge(card) }' },
  { path: 'tests/unit/checkout.test.ts', text: "describe('FR-0003 pago con tarjeta', () => { it('cobra', () => {}) })" },
  { path: 'content/projects.ts', text: Array.from({ length: 400 }, (_, i) => `palabra${i} tema oscuro carrito pago tarjeta feed`).join(' ') },
  { path: 'content/i18n/es/admin.json', text: '{ "panel": "Panel", "mensajes": "Mensajes nuevos" }' },
]

describe('cotejo-trace', () => {
  it('parte identificadores en camelCase y snake_case, sin tildes', () => {
    expect(splitCode('ThemeToggle use_dark_mode Canción')).toEqual(['theme', 'toggle', 'use', 'dark', 'mode', 'cancion'])
  })

  it('clasifica código, pruebas, textos de la interfaz, specs y ADR', () => {
    expect(classify('components/A.tsx')).toBe('code')
    expect(classify('tests/unit/a.test.ts')).toBe('test')
    expect(classify('content/i18n/es/a.json')).toBe('ui-text')
    expect(classify('specs/047-x/spec.md')).toBe('spec')
    expect(classify('docs/adr/0001-algo.md')).toBe('adr')
  })

  it('el puente sale del léxico genérico y del glosario de la spec', () => {
    expect(bridgeTerms('El visitante DEBE cambiar el tema oscuro', {})).toEqual(expect.arrayContaining(['theme', 'dark', 'toggle']))
    expect(bridgeTerms('El visitante DEBE cambiar el tema oscuro', { lexicon: null })).toEqual([])
    expect(bridgeTerms('La bitácora DEBE guardarse', { lexicon: null, glossary: [{ term: 'Bitácora', codeNames: ['AuditLog'] }] })).toEqual(['audit', 'log'])
  })

  it('sin puente el español no encuentra el componente en inglés; con puente sí', () => {
    const index = buildIndex(FILES)
    const unit = [{ id: 'FR-0001', text: 'El visitante DEBE poder cambiar entre tema claro y tema oscuro.' }]
    const sin = possiblyImplemented(unit, index, { lexicon: null })[0]
    const con = possiblyImplemented(unit, index, {})[0]
    expect(sin?.top[0]?.path).not.toBe('components/shell/ThemeToggle.tsx')
    expect(con?.top[0]?.path).toBe('components/shell/ThemeToggle.tsx')
    expect(con?.top[0]?.pathTerms).toEqual(expect.arrayContaining(['theme']))
    expect(con?.confidence).not.toBe('baja')
  })

  it('baja de peso los archivos imán y devuelve los tres más probables con términos y puntaje por método', () => {
    const index = buildIndex(FILES, { magnets: ['content/projects.ts'] })
    const [r] = possiblyImplemented([{ id: 'FR-0002', text: 'El blog DEBE publicar un feed RSS.' }], index)
    expect(r?.top.length).toBeLessThanOrEqual(3)
    expect(r?.top[0]?.path).toBe('app/[lang]/feed.xml/rss.ts')
    const magnet = r?.top.find((h) => h.path === 'content/projects.ts')
    if (magnet) expect(magnet.score).toBeLessThan(magnet.scores.bridge)
    expect(r?.top[0]?.scores).toEqual(expect.objectContaining({ bm25: expect.any(Number), bridge: expect.any(Number), idLiteral: 0 }))
    expect(r?.top[0]?.terms.length).toBeGreaterThan(0)
  })

  it('un ID de la spec citado en una prueba da confianza alta', () => {
    const index = buildIndex(FILES)
    expect(index.idMentions['FR-0003']).toEqual(['tests/unit/checkout.test.ts'])
    const [r] = possiblyImplemented([{ id: 'FR-0003', text: 'El comprador DEBE pagar con tarjeta.' }], index)
    expect(r?.top[0]?.path).toBe('tests/unit/checkout.test.ts')
    expect(r?.top[0]?.scores.idLiteral).toBe(1)
    expect(r?.confidence).toBe('alta')
  })

  it('los textos de la interfaz no dan confianza por su ruta, y lo que no existe no se afirma', () => {
    const index = buildIndex(FILES)
    const [r] = possiblyImplemented([{ id: 'FR-0004', text: 'El panel DEBE enviar una notificación a Slack con cada mensaje nuevo.' }], index)
    expect(r?.confidence).toBe('baja')
    expect(traceFindings([r as NonNullable<typeof r>], 'spec.md', DEFAULT_RULES)).toEqual([])
  })

  it('el índice se serializa en JSON y da los mismos resultados al cargarlo', () => {
    const index = buildIndex(FILES, { generatedAt: '2026-11-27' })
    const again = loadIndex(JSON.stringify(index))
    const unit = [{ id: 'FR-0001', text: 'El visitante DEBE poder cambiar el tema oscuro.' }]
    expect(possiblyImplemented(unit, again)).toEqual(possiblyImplemented(unit, index))
    expect(again.index.generatedAt).toBe('2026-11-27')
  })

  it('emite hallazgos de nota en la capa C4 que dicen «posiblemente implementado»', () => {
    const index = buildIndex(FILES)
    const results = possiblyImplemented([{ id: 'FR-0001', text: 'El visitante DEBE poder cambiar entre tema claro y tema oscuro.', line: 7 }], index)
    const [f] = traceFindings(results, 'spec.md', DEFAULT_RULES)
    expect(f?.rule).toBe('trace.possibly-implemented')
    expect(f?.family).toBe('coverage')
    expect(f?.layers).toEqual(['C4'])
    expect(f?.severity).toBe('note')
    expect(f?.evidence[0]).toMatchObject({ file: 'spec.md', line: 7, unitId: 'FR-0001' })
    expect(String(f?.components.files)).toContain('components/shell/ThemeToggle.tsx')
  })
})
