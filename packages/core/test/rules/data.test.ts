import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { analyze, DEFAULT_RULES, extendRuleSet, ingest, normalizeForCompare, parseNumber, ruleSetFromData, sha256Hex, type RawRuleSet } from 'cotejo-core'
import { loadRawRules } from '../../../../scripts/build-rules.mjs'
import { run } from '../helpers.js'

describe('reglas como datos', () => {
  it('DEFAULT_RULES es exactamente lo que dicen los YAML de rules/', () => {
    const raw = loadRawRules() as RawRuleSet
    expect(ruleSetFromData(raw)).toEqual(DEFAULT_RULES)
  })

  it('cada regla trae familia, severidad, peso y mensajes en español e inglés', () => {
    for (const r of DEFAULT_RULES.rules) {
      expect(r.why.es && r.why.en && r.howToRefute.es && r.howToRefute.en, r.id).toBeTruthy()
      if (r.kind === 'fact') expect(r.weight, r.id).toBe(1)
    }
    expect(DEFAULT_RULES.rules.find((r) => r.id === 'language.vague')?.weight).toBe(0.7)
  })

  it('un equipo extiende diccionarios y cambia severidades sin tocar código', () => {
    const custom = extendRuleSet(DEFAULT_RULES, {
      rules: [{ id: 'language.vague', level: 'error' }],
      dictionaries: { es: { vague: ['pronto'] } },
    })
    const text = '# Spec\n\n- **FR-0001**: El pedido DEBE llegar pronto.\n'
    const before = run(text)
    expect(before.findings.filter((f) => f.rule === 'language.vague')).toEqual([])
    const after = analyze({ text, path: 'spec.md' }, { rules: custom })
    expect(after.findings.filter((x) => x.rule === 'language.vague').map((x) => [x.components.term, x.severity])).toEqual([['pronto', 'error']])
    expect(after.reproducibility.configHash).not.toBe(before.reproducibility.configHash)
  })

  it('rechaza reglas mal formadas con un mensaje claro', () => {
    expect(() => extendRuleSet(DEFAULT_RULES, { rules: [{ id: 'x.y', family: 'nope', level: 'error', kind: 'fact', weight: 1, why: { es: 'a', en: 'a' }, howToRefute: { es: 'a', en: 'a' } }] })).toThrow(/familia desconocida/)
  })
})

describe('utilidades del núcleo', () => {
  it('el SHA-256 propio coincide con el de Node, también con tildes y emoji', () => {
    for (const s of ['', 'abc', 'Sesión óptima ñandú 🚀', 'x'.repeat(1000)]) expect(sha256Hex(s)).toBe(createHash('sha256').update(s, 'utf8').digest('hex'))
  })

  it('normaliza para comparar sin tocar la evidencia', () => {
    expect(normalizeForCompare('La SESIÓN, del Vendedor!')).toBe('la sesion del vendedor')
    const doc = ingest('- **FR-0001**: La SESIÓN del Vendedor.\n', 'spec.md', [DEFAULT_RULES.dictionaries.es])
    expect(doc.units[0]?.text).toBe('FR-0001: La SESIÓN del Vendedor.')
  })

  it('lee números con separadores de español y de inglés', () => {
    expect(parseNumber('10.000', 'es')).toBe(10000)
    expect(parseNumber('0,86', 'es')).toBe(0.86)
    expect(parseNumber('10,000', 'en')).toBe(10000)
    expect(parseNumber('0.86', 'en')).toBe(0.86)
    expect(parseNumber('1.5.3', 'es')).toBeNull()
  })

  it('da id estable y posición exacta a cada unidad, sin depender de remark', () => {
    const text = '# T\n\n## Requisitos\n\n- **FR-0001**: Uno\n  sigue aquí.\n  - Sub ítem del uno.\n- **FR-0002**: Dos.\n\n| ID | Texto |\n|---|---|\n| SC-0001 | Tres |\n\n```\n- **FR-9999**: dentro de código\n```\n'
    const doc = ingest(text, 'spec.md', [DEFAULT_RULES.dictionaries.es])
    expect(doc.units.map((u) => [u.key, u.kind, u.line, u.unitId])).toEqual([
      ['FR-0001', 'requirement', 5, 'FR-0001'],
      [doc.units[1]?.key, 'requirement', 7, 'FR-0001'],
      ['FR-0002', 'requirement', 8, 'FR-0002'],
      ['SC-0001', 'criterion', 12, 'SC-0001'],
    ])
    expect(doc.units[0]?.text).toBe('FR-0001: Uno sigue aquí.')
    expect(doc.idDefs.has('FR-9999')).toBe(false)
    expect(sha256Hex(text)).toHaveLength(64)
  })
})

describe('parser: ítems vacíos y números al inicio de una línea', () => {
  it('una línea que empieza con «28.» dentro de un ítem sigue su texto y no rompe el análisis (regresión de la 0.2.0)', () => {
    const text = '# 060 — Algo\n\n## Requisitos\n\n- **FR-6001** Con Node 22, los paquetes pasan a la versión del\n  28.\n- **FR-6002** Otro.\n'
    const doc = ingest(text, 'spec.md', [DEFAULT_RULES.dictionaries.es])
    expect(doc.units.map((u) => [u.label, u.text])).toEqual([
      ['FR-6001', 'FR-6001 Con Node 22, los paquetes pasan a la versión del 28.'],
      ['FR-6002', 'FR-6002 Otro.'],
    ])
    expect(() => run(text)).not.toThrow()
  })

  it('un ítem vacío entre dos listas no rompe el análisis y las listas no cambian', () => {
    const doc = ingest('1. Uno\n2. Dos\n-\n- Cuatro\n', 'x.md', [DEFAULT_RULES.dictionaries.es])
    expect(doc.units.map((u) => u.text)).toEqual(['Uno', 'Dos', '', 'Cuatro'])
  })
})

describe('modelo del documento', () => {
  it('guarda las tablas con su encabezado, los bloques de código con su marca y el origen de cada unidad', () => {
    const text = ['# T', '', '## Requisitos', '', '- **FR-0001**: Uno.', '', '| Archivo | Qué |', '|---|---|', '| `lib/a.ts` | Algo |', '', '```bash', 'npm test', '```', '', 'Un párrafo.', ''].join('\n')
    const doc = ingest(text, 'spec.md', [DEFAULT_RULES.dictionaries.es])
    expect(doc.tables.map((t) => [t.line, t.header.map((c) => c.text), t.rows.map((r) => r.cells.map((c) => [c.text, c.code]))])).toEqual([
      [7, ['Archivo', 'Qué'], [[['lib/a.ts', true], ['Algo', false]]]],
    ])
    expect(doc.codeBlocks).toEqual([{ line: 11, endLine: 13, info: 'bash', section: 1, closed: true }])
    expect(doc.units.map((u) => u.source)).toEqual(['item', 'row', 'paragraph'])
  })
})
