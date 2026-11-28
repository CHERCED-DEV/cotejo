import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { analyzeFile, combineSarif, fingerprints, readBaseline, DEFAULT_BASELINE } from 'cotejo'
import { compactSummary, toMarkdown, type CotejoReport, type Lang, type Profile, type Severity } from 'cotejo-core'

export type ActionEnv = Readonly<Record<string, string | undefined>>

export function globToRegExp(glob: string): RegExp {
  let re = ''
  for (let i = 0; i < glob.length; i++) {
    const ch = glob[i] as string
    if (ch === '*') {
      if (glob[i + 1] === '*') {
        re += glob[i + 2] === '/' ? '(?:.*/)?' : '.*'
        i += glob[i + 2] === '/' ? 2 : 1
      } else re += '[^/]*'
    } else if (ch === '?') re += '[^/]'
    else re += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  }
  return new RegExp(`^${re}$`)
}

export function selectSpecs(files: readonly string[], patterns: readonly string[]): string[] {
  const res = patterns.map(globToRegExp)
  return [...new Set(files.map((f) => f.replace(/\\/g, '/')).filter((f) => res.some((r) => r.test(f))))].sort()
}

function git(args: string[], cwd: string): string {
  return execFileSync('git', ['-c', 'core.fsmonitor=false', ...args], { cwd, encoding: 'utf8', maxBuffer: 1 << 26 })
}

export function changedFiles(env: ActionEnv, cwd: string): string[] | null {
  const eventPath = env.GITHUB_EVENT_PATH
  if (!eventPath || !existsSync(eventPath)) return null
  const event = JSON.parse(readFileSync(eventPath, 'utf8')) as { pull_request?: { base?: { sha?: string }; head?: { sha?: string } }; before?: string; after?: string }
  const base = event.pull_request?.base?.sha ?? event.before
  const head = event.pull_request?.head?.sha ?? event.after ?? 'HEAD'
  if (!base || /^0+$/.test(base)) return null
  try {
    return git(['diff', '--name-only', '--diff-filter=ACMR', `${base}...${head}`], cwd).split('\n').filter(Boolean)
  } catch {
    try {
      return git(['diff', '--name-only', '--diff-filter=ACMR', base, head], cwd).split('\n').filter(Boolean)
    } catch {
      return null
    }
  }
}

export function allFiles(cwd: string): string[] {
  return git(['ls-files'], cwd).split('\n').filter(Boolean)
}

const RANK: Record<Severity, number> = { error: 0, warning: 1, note: 2 }

export function run(env: ActionEnv, cwd: string, log: (s: string) => void): number {
  const input = (name: string, fallback = '') => (env[`INPUT_${name.toUpperCase().replace(/-/g, '_')}`] ?? '').trim() || fallback
  const patterns = input('specs', 'specs/**/spec.md')
    .split(/[\n,]/)
    .map((p) => p.trim())
    .filter(Boolean)
  const profile = (input('perfil') || undefined) as Profile | undefined
  const lang = (input('idioma') || undefined) as Lang | undefined
  const max = Number(input('max-resultados', '1000'))
  const sarifPath = resolve(cwd, input('sarif', 'cotejo.sarif'))
  const markdownPath = resolve(cwd, input('markdown', 'cotejo.md'))
  const failOn = input('falla-con', 'nunca')
  const all = input('todas', 'false') === 'true'
  const changed = all ? null : changedFiles(env, cwd)
  const candidates = changed ?? allFiles(cwd)
  const specs = selectSpecs(candidates, patterns).filter((f) => existsSync(resolve(cwd, f)))
  const baselinePath = resolve(cwd, input('linea-base', DEFAULT_BASELINE))
  const baseline = existsSync(baselinePath) ? fingerprints(readBaseline(baselinePath)) : []
  const reports: CotejoReport[] = []
  for (const spec of specs) {
    const a = analyzeFile(spec, { root: cwd, ...(profile ? { profile } : {}), ...(lang ? { lang } : {}), baseline })
    reports.push(a.report)
    log(compactSummary(a.report, lang ?? a.report.lang))
  }
  const sarif = combineSarif(reports, Number.isFinite(max) ? max : 1000)
  writeFileSync(sarifPath, `${JSON.stringify(sarif, null, 2)}\n`)
  const md = reports.map((r) => toMarkdown(r, lang ?? r.lang)).join('\n---\n\n')
  writeFileSync(markdownPath, md || `# Cotejo\n\nNo hay specs cambiadas que coincidan con ${patterns.join(', ')}.\n`)
  const props = sarif.runs[0]?.properties
  const counts = reports.reduce((acc, r) => ({ error: acc.error + r.counts.error, warning: acc.warning + r.counts.warning, note: acc.note + r.counts.note }), { error: 0, warning: 0, note: 0 })
  const summary = [
    '## Cotejo',
    '',
    `Specs analizadas: ${specs.length}${changed ? ' (solo las que cambian en este evento)' : ''}.`,
    '',
    '| Errores | Advertencias | Notas | Resultados en el SARIF | Fuera del SARIF |',
    '|---:|---:|---:|---:|---:|',
    `| ${counts.error} | ${counts.warning} | ${counts.note} | ${sarif.runs[0]?.results.length ?? 0} | ${props?.omittedResults ?? 0} |`,
    '',
    props && props.omittedResults > 0 ? `El SARIF lleva los ${max} resultados más severos; ${props.omittedResults} quedaron fuera y están en el reporte Markdown.` : '',
    '',
  ].join('\n')
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, summary)
  log(summary)
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `sarif=${sarifPath}\nmarkdown=${markdownPath}\nspecs=${specs.length}\nerrores=${counts.error}\n`)
  const threshold = failOn === 'nunca' || failOn === 'never' ? null : (failOn as Severity)
  if (threshold && RANK[threshold] !== undefined && reports.some((r) => r.findings.some((f) => RANK[f.severity] <= RANK[threshold]))) return 1
  return 0
}
