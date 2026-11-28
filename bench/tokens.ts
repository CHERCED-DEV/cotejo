import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { analyze, compactSummary, CORE_VERSION, estimateTokens, toMarkdown } from 'cotejo-core'
import { ensureCorpus, ROOT, SEEDS } from './corpus.js'

export type TokenRow = { corpus: string; lines: number; specTokens: number; compactTokens: number; ratio: number; markdownTokens: number; jsonBytes: number; specBytes: number }

export function measureTokens(name: string, text: string): TokenRow {
  const report = analyze({ text, path: name })
  const compact = compactSummary(report, report.lang)
  const specTokens = estimateTokens(text)
  const compactTokens = estimateTokens(compact)
  return {
    corpus: name,
    lines: text.split('\n').length - 1,
    specTokens,
    compactTokens,
    ratio: Math.round((compactTokens / specTokens) * 10000) / 10000,
    markdownTokens: estimateTokens(toMarkdown(report, report.lang)),
    jsonBytes: Buffer.byteLength(JSON.stringify(report)),
    specBytes: Buffer.byteLength(text),
  }
}

function main() {
  const rows = SEEDS.map((seed) => measureTokens(`sintetico-semilla-${seed}`, readFileSync(ensureCorpus(seed).spec, 'utf8')))
  const out = join(ROOT, 'bench', 'results')
  mkdirSync(out, { recursive: true })
  const result = {
    cotejo: CORE_VERSION,
    estimador: 'cotejo-core estimateTokens: cada palabra cuenta ceil(largo / 4) tokens y cada signo, 1. Es el mismo en los dos lados',
    filas: rows,
  }
  writeFileSync(join(out, 'tokens.json'), `${JSON.stringify(result, null, 2)}\n`)
  const md = [
    `# Tokens que se ahorra el agente (Cotejo ${CORE_VERSION})`,
    '',
    `Estimador: ${result.estimador}.`,
    '',
    '| Corpus | Líneas | Tokens de la spec | Tokens del resumen compacto | Proporción | Tokens del Markdown |',
    '|---|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.corpus} | ${r.lines} | ${r.specTokens} | ${r.compactTokens} | ${(r.ratio * 100).toFixed(2)} % | ${r.markdownTokens} |`),
    '',
  ].join('\n')
  writeFileSync(join(out, 'tokens.md'), md)
  console.log(md)
}

main()
