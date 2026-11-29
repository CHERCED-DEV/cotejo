import { describe, expect, it } from 'vitest'
import { analyze, DEFAULT_RULES, mergeFindings, toMarkdown } from 'cotejo-core'
import { lowercaseModals, nliRank, pairKey, SEMANTIC_MODELS, semanticCandidates, semanticFindings, transformersEmbedder, transformersNli, type NliScores, type SemanticUnit } from 'cotejo-semantic'
import { bagEmbedder, ruleNli } from './doubles.js'

const U = (key: string, text: string, line = 1): SemanticUnit => ({ id: key, key, text, line })

const UNITS: SemanticUnit[] = [
  U('FR-1', 'El comprador DEBE poder consultar la factura desde el portal web.', 10),
  U('FR-2', 'El comprador DEBE poder consultar y descargar la factura desde el portal web.', 11),
  U('FR-3', 'El comprador NO DEBE poder consultar la factura desde el portal web.', 12),
  U('FR-4', 'El operador de bodega DEBE iniciar el conteo de inventario cada mañana.', 13),
  U('FR-5', 'Las notificaciones al comprador DEBEN enviarse solo por correo electrónico.', 14),
  U('FR-6', 'Las notificaciones al comprador DEBEN enviarse únicamente por SMS.', 15),
  U('FR-7', 'El transportador DEBE imprimir la guía de transporte del lote de despacho.', 16),
]

describe('C2: embeddings que proponen candidatos', () => {
  it('propone pares con coseno de 0,86 o más, hasta 5 vecinos por unidad, ordenados y sin veredicto', async () => {
    const candidates = await semanticCandidates(UNITS, { model: bagEmbedder() })
    const keys = candidates.map((c) => pairKey(c.a, c.b))
    expect(keys).toContain('FR-1|FR-2')
    expect(keys).toContain('FR-1|FR-3')
    expect(keys).not.toContain('FR-4|FR-7')
    for (const c of candidates) {
      expect(c.cosine).toBeGreaterThanOrEqual(0.86)
      expect(Object.keys(c).sort()).toEqual(['a', 'b', 'cosine'])
    }
    for (let i = 1; i < candidates.length; i++) expect((candidates[i - 1] as { cosine: number }).cosine).toBeGreaterThanOrEqual((candidates[i] as { cosine: number }).cosine)
  })

  it('saca los pares que la capa determinista ya resolvió y respeta k', async () => {
    const candidates = await semanticCandidates(UNITS, { model: bagEmbedder(), exclude: new Set(['FR-1|FR-3']), k: 1 })
    const keys = candidates.map((c) => pairKey(c.a, c.b))
    expect(keys).not.toContain('FR-1|FR-3')
    const perUnit = new Map<string, number>()
    for (const c of candidates) for (const k of [c.a.key, c.b.key]) perUnit.set(k, (perUnit.get(k) ?? 0) + 1)
    expect(Math.max(...perUnit.values())).toBeLessThanOrEqual(2)
  })

  it('es determinista: el mismo modelo y la misma entrada dan los mismos candidatos', async () => {
    expect(await semanticCandidates(UNITS, { model: bagEmbedder() })).toEqual(await semanticCandidates(UNITS, { model: bagEmbedder() }))
  })
})

describe('C3: NLI que ordena candidatos, con los cinco recortes de la 014', () => {
  it('devuelve listas ordenadas de contradicciones y casi duplicados, no veredictos', async () => {
    const candidates = await semanticCandidates(UNITS, { model: bagEmbedder() })
    const r = await nliRank(candidates, { model: ruleNli() })
    expect(pairKey((r.contradictions[0] as { a: SemanticUnit; b: SemanticUnit }).a, (r.contradictions[0] as { a: SemanticUnit; b: SemanticUnit }).b)).toBe('FR-1|FR-3')
    expect(r.nearDuplicates.map((p) => pairKey(p.a, p.b))).toContain('FR-1|FR-2')
    for (let i = 1; i < r.contradictions.length; i++) expect((r.contradictions[i - 1] as { contradiction: number }).contradiction).toBeGreaterThanOrEqual((r.contradictions[i] as { contradiction: number }).contradiction)
  })

  it('recorte 1 y 2: tres vecinos como máximo y filtro léxico de palabras de contenido', async () => {
    const texts: Record<string, string> = {
      A: 'El comprador DEBE ver la factura.',
      B: 'El comprador DEBE ver la factura en el portal.',
      C: 'Un pedido despachado DEBE poder modificarse.',
      D: 'El comprador DEBE ver la factura mensual.',
      E: 'El comprador DEBE ver la factura anual.',
    }
    const keys = Object.keys(texts)
    const candidates = keys.flatMap((x, i) => keys.slice(i + 1).map((y, j) => ({ a: U(x, texts[x] as string), b: U(y, texts[y] as string), cosine: 0.99 - (i * 4 + j) * 0.01 })))
    const r = await nliRank(candidates, { model: ruleNli() })
    expect(r.stats.candidates).toBe(10)
    expect(r.stats.afterK).toBe(9)
    expect(r.stats.afterLexical).toBe(5)
    const ranked = [...r.contradictions, ...r.nearDuplicates].map((p) => pairKey(p.a, p.b))
    expect(ranked).not.toContain('D|E')
    expect(ranked.some((k) => k.includes('C'))).toBe(false)
  })

  it('recorte 3: el segundo sentido solo corre si el primero da contradicción o implicación', async () => {
    const model = ruleNli()
    const candidates = [
      { a: U('A', 'El comprador DEBE ver la factura en el portal.'), b: U('B', 'El comprador NO DEBE ver la factura en el portal.'), cosine: 0.95 },
      { a: U('C', 'El conteo de inventario DEBE correr a la medianoche.'), b: U('D', 'El conteo de pedidos DEBE revisarse cada mes.'), cosine: 0.9 },
    ]
    const r = await nliRank(candidates, { model, cuts: { lexicalFilter: false } })
    expect(r.stats.inferences).toBe(3)
    const neutral = [...r.contradictions, ...r.nearDuplicates].find((p) => p.a.key === 'C')
    expect(neutral?.backward ?? null).toBeNull()
  })

  it('recorte 4: lotes ordenados por longitud', async () => {
    const model = ruleNli()
    const long = 'El comprador DEBE poder consultar el historial completo de facturas emitidas durante el último año fiscal.'
    const candidates = [
      { a: U('A', long), b: U('B', `${long} Sin cambios.`), cosine: 0.95 },
      { a: U('C', 'El comprador DEBE ver la factura.'), b: U('D', 'El comprador DEBE ver la factura hoy.'), cosine: 0.94 },
    ]
    await nliRank(candidates, { model, cuts: { batchSize: 1, oneDirectionFirst: false } })
    const lengths = model.batches.slice(0, 2).map((b) => (b[0]?.premise.length ?? 0) + (b[0]?.hypothesis.length ?? 0))
    expect(lengths[0]).toBeLessThan(lengths[1] as number)
  })

  it('recorte 5: caché por huella del par; la segunda corrida no llama al modelo', async () => {
    const model = ruleNli()
    const cache = new Map<string, NliScores>()
    const candidates = await semanticCandidates(UNITS, { model: bagEmbedder() })
    const first = await nliRank(candidates, { model, cuts: { cache } })
    const calls = model.batches.length
    const second = await nliRank(candidates, { model, cuts: { cache } })
    expect(model.batches.length).toBe(calls)
    expect(second.stats.inferences).toBe(0)
    expect(second.stats.cacheHits).toBe(first.stats.inferences)
    expect(second.contradictions).toEqual(first.contradictions)
  })

  it('pasa los modales a minúsculas antes del NLI (medido en la 014)', async () => {
    expect(lowercaseModals('El comprador NO DEBE ver la factura y DEBEN verla los auditores.')).toBe('El comprador no debe ver la factura y deben verla los auditores.')
    const model = ruleNli()
    await nliRank([{ a: U('A', 'El comprador DEBE ver la factura.'), b: U('B', 'El comprador NO DEBE ver la factura.'), cosine: 0.9 }], { model })
    expect(model.batches[0]?.[0]?.premise).toBe('El comprador debe ver la factura.')
  })
})

describe('hallazgos de C2 y C3', () => {
  it('salen como notas ordenadas con su puesto, sus probabilidades y el aviso de que no son veredicto', async () => {
    const candidates = await semanticCandidates(UNITS, { model: bagEmbedder() })
    const ranking = await nliRank(candidates, { model: ruleNli() })
    const findings = semanticFindings(ranking, 'spec.md', DEFAULT_RULES)
    const contra = findings.filter((f) => f.rule === 'semantic.contradiction')
    const near = findings.filter((f) => f.rule === 'semantic.near-duplicate')
    expect(contra[0]?.components).toMatchObject({ rank: 1, contradiction: 0.95, threshold: 0.9 })
    expect(contra[0]?.evidence.map((e) => e.line)).toEqual([10, 12])
    expect(contra.map((f) => f.evidence.map((e) => e.unitId).join('~'))).not.toContain('FR-5~FR-6')
    expect(near.length).toBeGreaterThan(0)
    for (const f of findings) {
      expect(f.severity).toBe('note')
      expect(f.layers).toEqual(['C2', 'C3'])
      expect(f.why.es).toContain('no un veredicto')
      expect(f.why.en).toContain('not a verdict')
    }
  })
})

describe('adaptadores para Transformers.js, con dobles', () => {
  it('el embebedor toma la salida plana del pipeline y la parte por texto', async () => {
    const fake = async (texts: string[]) => ({ data: Float32Array.from(texts.flatMap((_, i) => [i, 1, 0])), dims: [texts.length, 3] })
    const e = transformersEmbedder(fake, 'Xenova/multilingual-e5-small', 'abc')
    expect(await e.embed(['a', 'b'])).toEqual([
      [0, 1, 0],
      [1, 1, 0],
    ])
    expect(e.sha256).toBe('abc')
  })

  it('el NLI aplica softmax y mapea las etiquetas del modelo', async () => {
    const tokenizer = (premises: string[]) => ({ n: premises.length })
    const model = Object.assign(async (inputs: unknown) => ({ logits: { data: Float32Array.from(Array.from({ length: (inputs as { n: number }).n }, () => [5, 0, 0]).flat()), dims: [(inputs as { n: number }).n, 3] } }), {
      config: { id2label: { '0': 'CONTRADICTION', '1': 'NEUTRAL', '2': 'ENTAILMENT' } },
    })
    const nli = transformersNli(tokenizer, model, 'MoritzLaurer/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7')
    const [s] = await nli.classify([{ premise: 'a', hypothesis: 'b' }])
    expect(s?.contradiction).toBeGreaterThan(0.98)
    expect((s?.entailment ?? 0) + (s?.neutral ?? 0) + (s?.contradiction ?? 0)).toBeCloseTo(1, 6)
  })
})

describe('modelos fijados por su revisión de Hugging Face', () => {
  const SPEC = '# Spec\n\n- **FR-0001**: El comprador DEBE ver la factura.\n'
  const tokenizer = (premises: string[]) => ({ n: premises.length })
  const classifier = Object.assign(async (inputs: unknown) => ({ logits: { data: new Float32Array((inputs as { n: number }).n * 3), dims: [(inputs as { n: number }).n, 3] } }), {
    config: { id2label: { '0': 'entailment', '1': 'neutral', '2': 'contradiction' } },
  })

  it('cada modelo de C2 y C3 queda fijado por un commit, con la variante int8 que se carga', () => {
    const pins = [SEMANTIC_MODELS.embeddings, SEMANTIC_MODELS.nli.es, SEMANTIC_MODELS.nli.en]
    expect(pins.map((p) => p.id)).toEqual(['Xenova/multilingual-e5-small', 'Xenova/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7', 'Xenova/nli-deberta-v3-xsmall'])
    for (const p of pins) {
      expect(p.revision).toMatch(/^[0-9a-f]{40}$/)
      expect(p.dtype).toBe('q8')
      expect(p.file).toBe('onnx/model_quantized.onnx')
    }
  })

  it('sin sha256, como en el navegador, el reporte dice la revisión fijada y no «desconocido»', () => {
    const { embeddings, nli } = SEMANTIC_MODELS
    const fake = async (texts: string[]) => ({ data: new Float32Array(texts.length * 3), dims: [texts.length, 3] })
    const embedder = transformersEmbedder(fake, embeddings.id, { revision: embeddings.revision })
    const nliModel = transformersNli(tokenizer, classifier, nli.es.id, { revision: nli.es.revision })
    expect([embedder.sha256, embedder.revision]).toEqual([undefined, embeddings.revision])
    const report = mergeFindings(analyze({ text: SPEC, path: 'spec.md' }), { models: [embedder, nliModel] })
    expect(report.reproducibility.models).toEqual([
      { id: nli.es.id, sha256: null, revision: nli.es.revision },
      { id: embeddings.id, sha256: null, revision: embeddings.revision },
    ])
    const es = toMarkdown(report, 'es')
    expect(es).toContain(`${embeddings.id} (revisión \`${embeddings.revision.slice(0, 12)}\`)`)
    expect(es).not.toContain('desconocido')
    expect(toMarkdown(report, 'en')).toContain(`${nli.es.id} (revision \`${nli.es.revision.slice(0, 12)}\`)`)
  })

  it('con sha256, como en la CLI, el reporte lo sigue mostrando', () => {
    const id = SEMANTIC_MODELS.embeddings.id
    const report = mergeFindings(analyze({ text: SPEC, path: 'spec.md' }), { models: [{ id, sha256: 'ab'.repeat(32) }] })
    expect(report.reproducibility.models).toEqual([{ id, sha256: 'ab'.repeat(32), revision: null }])
    expect(toMarkdown(report, 'es')).toContain(`${id} (\`abababababab\`)`)
  })
})
