import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { analyze, compactSummary, CORE_VERSION, estimateTokens, reportHash } from 'cotejo-core'
import { ensureCorpus, ROOT, SEEDS } from './corpus.js'
import { DETECTORS, evaluate, sumScores, type Detector, type Score, type Truth } from './evaluate.js'

type SeedRun = {
  seed: number
  corpus: { lines: number; bytes: number; units: number; specSha256: string; truthSha256: string }
  c1: { coldMs: number; warmMedianMs: number; warmRunsMs: number[]; cpuMs: number; maxRssMb: number; heapUsedMb: number }
  reproducible: { hashes: string[]; same: boolean }
  reportHash: string
  findings: { total: number; bySeverity: Record<string, number>; byRule: Record<string, number> }
  tokens: { spec: number; compact: number; ratio: number }
  scores: Record<Detector, Score>
}

const r1 = (n: number) => Math.round(n * 10) / 10

function child(seed: number): SeedRun {
  const c = ensureCorpus(seed)
  const text = readFileSync(c.spec, 'utf8')
  const truth = JSON.parse(readFileSync(c.truth, 'utf8')) as Truth
  const cpu0 = process.cpuUsage()
  const t0 = performance.now()
  const report = analyze({ text, path: 'spec-sintetica.md' })
  const coldMs = performance.now() - t0
  const cpu = process.cpuUsage(cpu0)
  const hashes = [reportHash(report)]
  const warm: number[] = []
  for (let i = 0; i < 4; i++) {
    const t = performance.now()
    const again = analyze({ text, path: 'spec-sintetica.md' })
    warm.push(performance.now() - t)
    hashes.push(reportHash(again))
  }
  const sorted = [...warm].sort((a, b) => a - b)
  const byRule: Record<string, number> = {}
  for (const f of report.findings) byRule[f.rule] = (byRule[f.rule] ?? 0) + 1
  const compact = compactSummary(report, 'es')
  const specTokens = estimateTokens(text)
  const compactTokens = estimateTokens(compact)
  return {
    seed,
    corpus: { lines: text.split('\n').length - 1, bytes: Buffer.byteLength(text), units: report.units, specSha256: c.hashes.spec, truthSha256: c.hashes.truth },
    c1: {
      coldMs: r1(coldMs),
      warmMedianMs: r1(((sorted[1] as number) + (sorted[2] as number)) / 2),
      warmRunsMs: warm.map(r1),
      cpuMs: r1((cpu.user + cpu.system) / 1000),
      maxRssMb: r1(process.resourceUsage().maxRSS / 1024),
      heapUsedMb: r1(process.memoryUsage().heapUsed / 1e6),
    },
    reproducible: { hashes: [...new Set(hashes)], same: new Set(hashes).size === 1 },
    reportHash: hashes[0] as string,
    findings: { total: report.findings.length, bySeverity: report.counts, byRule },
    tokens: { spec: specTokens, compact: compactTokens, ratio: Math.round((compactTokens / specTokens) * 10000) / 10000 },
    scores: evaluate(report, truth),
  }
}

function runChild(seed: number): SeedRun {
  const self = fileURLToPath(import.meta.url)
  const r = spawnSync(process.execPath, [self, '--hijo', String(seed)], { encoding: 'utf8', maxBuffer: 1 << 26 })
  if (r.status !== 0) throw new Error(`la medición de la semilla ${seed} falló: ${r.stderr}`)
  return JSON.parse(r.stdout) as SeedRun
}

function table(runs: readonly SeedRun[], total: Record<Detector, Score>): string {
  const head = `| Detector | ${runs.map((r) => `Semilla ${r.seed} (P / R / F1)`).join(' | ')} | Las tres (P / R / F1) | TP / FP / FN |`
  const sep = `|---|${runs.map(() => '---').join('|')}|---|---|`
  const fmt = (s: Score) => `${s.precision ?? '—'} / ${s.recall ?? '—'} / ${s.f1 ?? '—'}`
  const rows = DETECTORS.map((d) => `| ${d} | ${runs.map((r) => fmt(r.scores[d])).join(' | ')} | ${fmt(total[d])} | ${total[d].tp} / ${total[d].fp} / ${total[d].fn} |`)
  return [head, sep, ...rows].join('\n')
}

function main() {
  if (process.argv[2] === '--hijo') {
    process.stdout.write(JSON.stringify(child(Number(process.argv[3]))))
    return
  }
  const runs = SEEDS.map(runChild)
  const repeat = SEEDS.map((s) => runChild(s).reportHash)
  const total = Object.fromEntries(DETECTORS.map((d) => [d, sumScores(runs.map((r) => r.scores[d]))])) as Record<Detector, Score>
  const cpus = os.cpus()
  const result = {
    cotejo: CORE_VERSION,
    fecha: new Date().toLocaleDateString('sv-SE'),
    maquina: { cpu: cpus[0]?.model ?? 'desconocida', hilos: cpus.length, ramGb: Math.round(os.totalmem() / 1e8) / 10, node: process.version, plataforma: `${os.platform()} ${os.release()}` },
    semillas: runs,
    reproducibilidadEntreProcesos: runs.map((r, i) => ({ semilla: r.seed, mismoHash: r.reportHash === repeat[i] })),
    total,
  }
  const outDir = join(ROOT, 'bench', 'results')
  mkdirSync(outDir, { recursive: true })
  writeFileSync(join(outDir, 'sintetico.json'), `${JSON.stringify(result, null, 2)}\n`)
  const md = [
    `# Medición sintética de Cotejo ${CORE_VERSION}`,
    '',
    `Fecha: ${result.fecha}. Máquina: ${result.maquina.cpu}, ${result.maquina.hilos} hilos, ${result.maquina.ramGb} GB de RAM, Node ${result.maquina.node}, ${result.maquina.plataforma}.`,
    '',
    '## Precisión, recall y F1 de la capa C1',
    '',
    table(runs, total),
    '',
    '## Costo de la capa C1',
    '',
    '| Semilla | Líneas | Unidades | Frío | Caliente (mediana de 4) | CPU en frío | RSS pico del proceso | Hallazgos | Mismo hash en 5 corridas y en otro proceso |',
    '|---|---|---|---|---|---|---|---|---|',
    ...runs.map((r, i) => `| ${r.seed} | ${r.corpus.lines} | ${r.corpus.units} | ${r.c1.coldMs} ms | ${r.c1.warmMedianMs} ms | ${r.c1.cpuMs} ms | ${r.c1.maxRssMb} MB | ${r.findings.total} | ${r.reproducible.same && result.reproducibilidadEntreProcesos[i]?.mismoHash ? 'sí' : 'no'} |`),
    '',
    '## Tokens para el agente',
    '',
    '| Semilla | Spec completa | Resumen compacto | Proporción |',
    '|---|---|---|---|',
    ...runs.map((r) => `| ${r.seed} | ${r.tokens.spec} | ${r.tokens.compact} | ${(r.tokens.ratio * 100).toFixed(2)} % |`),
    '',
  ].join('\n')
  writeFileSync(join(outDir, 'sintetico.md'), md)
  console.log(md)
}

main()
