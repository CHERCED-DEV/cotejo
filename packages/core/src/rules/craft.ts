import { normalizeTitle, unitBody, type CodeBlockInfo, type DocModel, type Section, type TableCell, type TableInfo, type Unit } from '../ingest.js'
import { fold } from '../text.js'
import type { Dictionary, Evidence, RuleDefinition } from '../types.js'
import { clip, type RuleContext } from './context.js'

const LINE_REF = /(?<![\p{L}\p{N}_.@-])(?:[\p{L}\p{N}_.@[\]-]+\/)*[\p{L}\p{N}_@[\]-][\p{L}\p{N}_.@[\]-]*\.[A-Za-z][A-Za-z0-9]{0,7}(?::\d+(?:[:-]\d+)?|#L\d+(?:-L?\d+)?)(?![\p{L}\p{N}_])/gu
const SLASH_PATH = /^[\p{L}\p{N}_.@[\]{}*~-]*\/[\p{L}\p{N}_.@[\]{}*,~/-]*/u
const FILE_NAME = /^(?:[\p{L}\p{N}_.@[\]-]+\/)*[\p{L}\p{N}_@-][\p{L}\p{N}_.@-]*\.([A-Za-z][A-Za-z0-9]{0,7})(?![\p{L}\p{N}])/u
const COMMAND = /^(?:\$\s+)?([A-Za-z][\w.-]*)\s+\S/

const list = (ctx: RuleContext, rule: RuleDefinition, name: string): readonly string[] => ctx.param(rule, name, [] as readonly string[])
const normalizeFiller = (s: string) =>
  fold(s)
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

export function craftRules(ctx: RuleContext): void {
  implementationDetail(ctx)
  excludesRequired(ctx)
}

function sectionSet(doc: DocModel, titles: readonly string[]): Set<number> {
  const wanted = titles.map(normalizeTitle).filter(Boolean)
  const out = new Set<number>()
  for (const s of doc.sections) {
    const n = normalizeTitle(s.title)
    if ((s.parent !== null && out.has(s.parent)) || wanted.some((w) => n === w || n.startsWith(`${w} `))) out.add(s.index)
  }
  return out
}

function implementationDetail(ctx: RuleContext): void {
  const rule = ctx.rule('structure.implementation-detail')
  if (!rule) return
  const { doc } = ctx
  const skipped = sectionSet(doc, list(ctx, rule, 'skipSections'))
  const inSkipped = (section: number | null) => section !== null && skipped.has(section)
  const commands = new Set(list(ctx, rule, 'shellCommands').map((c) => c.toLowerCase()))
  const shells = new Set(list(ctx, rule, 'shellLanguages').map((c) => c.toLowerCase()))
  const extensions = new Set(list(ctx, rule, 'fileExtensions').map((c) => c.toLowerCase()))
  const fileColumns = new Set(ctx.dicts.flatMap((d) => d.fileColumns).map(normalizeFiller))
  const minRows = Number(ctx.param(rule, 'minFileRows', 2))

  const emit = (kind: string, detail: string, evidence: Evidence, key: readonly unknown[]) => {
    const shown = clip(detail, 80)
    const problem = ctx.phrase(rule, kind, { detail: shown })
    ctx.emit(rule, [evidence], [kind, ...key], { components: { kind, detail: shown }, langVars: { es: { problem: problem.es }, en: { problem: problem.en } } })
  }

  for (const u of doc.units as Unit[]) {
    if (inSkipped(u.section)) continue
    const ref = lineReference(u)
    if (ref) emit('path-line', ref.match, ctx.evidence({ unit: u.index, offset: ref.offset, fragment: ref.match }), [u.key, ref.match])
    for (const span of u.code) {
      const code = u.text.slice(span.start, span.end).trim()
      const m = COMMAND.exec(code)
      if (!m || !commands.has((m[1] as string).toLowerCase())) continue
      emit('command', code, ctx.evidence({ unit: u.index, offset: span.start, fragment: code }), [u.key, code])
      break
    }
  }

  const pathLike = (cell: TableCell): boolean => {
    const t = cell.text.trim()
    const f = FILE_NAME.exec(t)
    const known = f !== null && extensions.has((f[1] as string).toLowerCase())
    if (cell.code) return known || (SLASH_PATH.test(t) && /\p{L}/u.test(t))
    return known && t.includes('/')
  }
  for (const table of doc.tables) {
    if (inSkipped(table.section)) continue
    const hit = fileTableColumn(table, fileColumns, pathLike, minRows)
    if (hit === null) continue
    const header = table.header.map((c) => c.text.trim()).join(' | ')
    const firstRow = table.rows[0] ? (doc.units[table.rows[0].unit] as Unit).key : ''
    emit('file-table', header, ctx.docEvidence(table.line, table.column, header), [header, firstRow])
  }

  const seen = new Map<string, number>()
  for (const block of doc.codeBlocks) {
    if (inSkipped(block.section)) continue
    const first = firstCodeLine(doc, block)
    if (!isShell(block, first, shells, commands)) continue
    const detail = first || block.info
    const k = `${block.info}\u0000${detail}`
    const n = (seen.get(k) ?? 0) + 1
    seen.set(k, n)
    emit('shell-block', detail, ctx.docEvidence(block.line, 1, detail), [block.info, detail, n])
  }
}

function lineReference(u: Unit): { match: string; offset: number } | null {
  if (u.text.includes(':') || u.text.includes('#L')) {
    LINE_REF.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = LINE_REF.exec(u.text)) !== null) {
      const isPort = m[0].includes(':') && !m[0].includes('#L') && u.text.slice(Math.max(0, m.index - 2), m.index) === '//'
      if (!isPort) return { match: m[0], offset: m.index }
    }
  }
  for (const link of u.links) {
    LINE_REF.lastIndex = 0
    const m = LINE_REF.exec(link.url)
    if (m && link.url.includes('#L')) return { match: link.url, offset: link.at }
  }
  return null
}

function fileTableColumn(table: TableInfo, fileColumns: ReadonlySet<string>, pathLike: (c: TableCell) => boolean, minRows: number): number | null {
  const width = Math.max(table.header.length, ...table.rows.map((r) => r.cells.length))
  for (let c = 0; c < width; c++) {
    const cells = table.rows.map((r) => r.cells[c]).filter((x): x is TableCell => x !== undefined && x.text.trim().length > 0)
    const paths = cells.filter(pathLike).length
    const named = fileColumns.has(normalizeFiller(table.header[c]?.text ?? ''))
    if (named && paths > 0) return c
    if (c === 0 && cells.length >= minRows && paths >= minRows && paths * 2 >= cells.length) return c
  }
  return null
}

function firstCodeLine(doc: DocModel, block: CodeBlockInfo): string {
  const end = block.closed ? block.endLine - 1 : doc.lines.length
  for (let i = block.line; i < end; i++) {
    const t = (doc.lines[i] ?? '').trim()
    if (t) return t
  }
  return ''
}

function isShell(block: CodeBlockInfo, first: string, shells: ReadonlySet<string>, commands: ReadonlySet<string>): boolean {
  const lang = (block.info.split(/[\s{,]/)[0] ?? '').toLowerCase()
  if (lang) return shells.has(lang)
  if (/^\$\s/.test(first)) return true
  const m = COMMAND.exec(first)
  return m !== null && commands.has((m[1] as string).toLowerCase())
}

export function hasRealExcludes(doc: DocModel, dicts: readonly Dictionary[]): boolean {
  const markers = fillerSet(dicts)
  return doc.sections.some((s) => s.key === 'outOfScope' && excludesState(doc, s, markers) === 'real')
}

const fillerCache = new WeakMap<readonly Dictionary[], Set<string>>()

function fillerSet(dicts: readonly Dictionary[]): Set<string> {
  let s = fillerCache.get(dicts)
  if (!s) {
    s = new Set(dicts.flatMap((d) => d.emptyMarkers).map(normalizeFiller))
    fillerCache.set(dicts, s)
  }
  return s
}

function excludesState(doc: DocModel, s: Section, markers: ReadonlySet<string>): 'empty' | 'placeholder' | 'real' {
  if (s.units.length === 0 && s.codeBlocks === 0 && s.children.length === 0) return 'empty'
  if (s.children.length > 0 || s.codeBlocks > 0) return 'real'
  const fillers = s.units.every((i) => {
    const body = normalizeFiller(unitBody(doc.units[i] as Unit))
    return body.length === 0 || markers.has(body)
  })
  return fillers ? 'placeholder' : 'real'
}

function excludesRequired(ctx: RuleContext): void {
  const rule = ctx.rule('structure.excludes-required')
  if (!rule || ctx.profile === null) return
  const { doc } = ctx
  const outs = doc.sections.filter((s) => s.key === 'outOfScope')
  const report = (reason: string, evidence: Evidence, section: string, detail: string) => {
    const problem = ctx.phrase(rule, reason, { section, detail })
    ctx.emit(rule, [evidence], [reason, section], { components: { reason, section, detail }, langVars: { es: { problem: problem.es }, en: { problem: problem.en } } })
  }
  if (outs.length === 0) {
    const missing = ctx.rule('structure.missing-section')
    const required = missing ? ctx.param(missing, `${ctx.profile}.required`, [] as readonly string[]) : []
    if (required.some((r) => r.split('|').some((k) => k.trim() === 'outOfScope'))) return
    const title = doc.sections.find((s) => s.depth === 1)
    report('missing', ctx.docEvidence(title?.line ?? 1, 1, title?.title ?? doc.path), '', '')
    return
  }
  const markers = fillerSet(ctx.dicts)
  const states = outs.map((s) => [s, excludesState(doc, s, markers)] as const)
  if (states.some(([, st]) => st === 'real')) return
  const emptyExcludes = ctx.rule('structure.empty-excludes')
  for (const [s, st] of states) {
    if (st === 'empty') {
      if (!emptyExcludes) report('empty', ctx.docEvidence(s.line, s.column, s.title), s.title, '')
      continue
    }
    const first = doc.units[s.units[0] as number] as Unit
    const detail = clip(unitBody(first), 60)
    report('placeholder', ctx.evidence({ unit: first.index }), s.title, detail)
  }
}
