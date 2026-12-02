import { GIVEN_WHEN, normalizeTitle, unitBody, type CodeBlockInfo, type DocModel, type Section, type TableCell, type TableInfo, type Unit } from '../ingest.js'
import { fold, foldedSet, foldPattern, LETTER_AFTER, LETTER_BEFORE, parseNumber, phraseRegex, tokenize, type Token } from '../text.js'
import type { Dictionary, Evidence, RuleDefinition } from '../types.js'
import { clip, type RuleContext } from './context.js'
import { maskQuotes } from './language.js'

const LINE_REF = /(?<![\p{L}\p{N}_.@-])(?:[\p{L}\p{N}_.@[\]-]+\/)*[\p{L}\p{N}_@[\]-][\p{L}\p{N}_.@[\]-]*\.[A-Za-z][A-Za-z0-9]{0,7}(?::\d+(?:[:-]\d+)?|#L\d+(?:-L?\d+)?)(?![\p{L}\p{N}_])/gu
const SLASH_PATH = /^[\p{L}\p{N}_.@[\]{}*~-]*\/[\p{L}\p{N}_.@[\]{}*,~/-]*/u
const FILE_NAME = /^(?:[\p{L}\p{N}_.@[\]-]+\/)*[\p{L}\p{N}_@-][\p{L}\p{N}_.@-]*\.([A-Za-z][A-Za-z0-9]{0,7})(?![\p{L}\p{N}])/u
const COMMAND = /^(?:\$\s+)?([A-Za-z][\w.-]*)\s+\S/
const YEAR = /^(19|20)\d\d$/
const PARENS = /\([^()\n]*\)/g

const list = (ctx: RuleContext, rule: RuleDefinition, name: string): readonly string[] => ctx.param(rule, name, [] as readonly string[])
const normalizeFiller = (s: string) =>
  fold(s)
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

export function craftRules(ctx: RuleContext): void {
  implementationDetail(ctx)
  excludesRequired(ctx)
  compoundCriterion(ctx)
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

type Vocab = {
  verbs: Set<string>
  modals: Set<string>
  negations: Set<string>
  determiners: Set<string>
  preverbs: Set<string>
  relatives: Set<string>
  conjunctions: RegExp | null
  before: RegExp | null
  after: RegExp | null
}

const vocabCache = new WeakMap<Dictionary, Vocab>()

const alternation = (items: readonly string[]) =>
  items
    .filter((t) => t.trim().length > 0)
    .map((t) => foldPattern(t.trim()))
    .sort((a, b) => b.length - a.length)
    .join('|')

function vocab(d: Dictionary): Vocab {
  let v = vocabCache.get(d)
  if (v) return v
  const before = alternation(d.comparatorsBefore)
  const after = alternation(d.comparatorsAfter)
  const dets = alternation(d.determiners)
  v = {
    verbs: foldedSet(d.resultVerbs),
    modals: foldedSet(d.modals),
    negations: foldedSet(d.negations),
    determiners: foldedSet(d.determiners),
    preverbs: foldedSet(d.preverbs),
    relatives: foldedSet(d.relativeWords),
    conjunctions: phraseRegex(d.conjunctions),
    before: before ? new RegExp(`(?:^|${LETTER_BEFORE})(?:${before})(?:\\s+(?:${dets || '(?!)'}))?\\s*$`, 'u') : null,
    after: after ? new RegExp(`^\\s*(?:${after})${LETTER_AFTER}`, 'u') : null,
  }
  vocabCache.set(d, v)
  return v
}

type Target = { key: string; unit: number; start: number; end: number }

function masked(u: Unit): string {
  return maskQuotes(u.foldedProse).replace(PARENS, (m) => ' '.repeat(m.length))
}

function targets(ctx: RuleContext, voc: Vocab, u: Unit, text: string, from: number): Target[] {
  const out: Target[] = []
  if (!voc.before && !voc.after) return out
  const { lex } = ctx
  const tokens = tokenize(text.slice(from))
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i] as Token
    if (t.kind !== 'num') continue
    let prev: Token | undefined
    for (let k = i - 1; k >= 0; k--) {
      if ((tokens[k] as Token).kind !== 'punct') {
        prev = tokens[k]
        break
      }
    }
    if (prev && prev.kind === 'word' && lex.labelWords.has(prev.value)) continue
    if (YEAR.test(t.value) || /^0\d/.test(t.value)) continue
    const value = parseNumber(t.value, ctx.lang)
    if (value === null) continue
    let end = t.end
    let unitName = ''
    let factor = 1
    const next = tokens[i + 1]
    if (next && (next.kind === 'word' || next.value === '%')) {
      const known = lex.units.get(next.value)
      if (known) {
        unitName = known.dimension
        factor = known.factor
        end = next.end
      } else if (next.kind === 'word' && !lex.stopwords.has(next.value)) {
        unitName = next.value
        end = next.end
      }
    }
    const start = from + t.start
    const stop = from + end
    const windowStart = Math.max(from, start - 32)
    const b = voc.before?.exec(text.slice(windowStart, start))
    const a = voc.after?.exec(text.slice(stop, stop + 32))
    if (!b && !a) continue
    out.push({ key: `${unitName}:${Math.round(value * factor * 1e6) / 1e6}`, unit: u.index, start: b ? windowStart + b.index : start, end: a ? stop + a[0].length : stop })
  }
  return out
}

function words(text: string): string[] {
  return tokenize(text)
    .filter((t) => t.kind !== 'punct')
    .map((t) => t.value)
}

function startsClause(tokens: readonly string[], voc: Vocab, window: number): boolean {
  let i = 0
  while (i < tokens.length && (voc.negations.has(tokens[i] as string) || voc.preverbs.has(tokens[i] as string))) i++
  const first = tokens[i]
  if (first === undefined) return false
  if (voc.verbs.has(first) || voc.modals.has(first)) return true
  if (!voc.determiners.has(first)) return false
  for (let j = i + 2; j <= i + window && j < tokens.length; j++) {
    const w = tokens[j] as string
    if (voc.relatives.has(w)) return false
    if (voc.verbs.has(w) || voc.modals.has(w)) return true
  }
  return false
}

const CLAUSE_END = /[;:!?]|\.(?!\d)/g
const RIGHT_END = /[;:!?]|[.,](?!\d)/
const SENTENCE_END = /[;!?]|\.(?!\d)/

function compoundResult(text: string, from: number, voc: Vocab, window: number): { first: [number, number]; second: [number, number] } | null {
  const re = voc.conjunctions
  if (!re) return null
  re.lastIndex = from
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) !== null) {
    let leftStart = from
    CLAUSE_END.lastIndex = from
    let c: RegExpExecArray | null
    while ((c = CLAUSE_END.exec(text)) !== null && c.index < m.index) leftStart = c.index + 1
    const rightStart = m.index + m[0].length
    const tail = text.slice(rightStart)
    const stop = RIGHT_END.exec(tail)
    const rightEnd = rightStart + (stop ? stop.index : tail.length)
    const left = words(text.slice(leftStart, m.index))
    if (!left.some((w, k) => (voc.verbs.has(w) || voc.modals.has(w)) && !voc.determiners.has(left[k - 1] ?? ''))) continue
    if (!startsClause(words(text.slice(rightStart, rightEnd)), voc, window)) continue
    return { first: [leftStart, m.index], second: [rightStart, rightEnd] }
  }
  return null
}

function criterionRoots(doc: DocModel): Map<number, Unit[]> {
  const eligible = (u: Unit): boolean => {
    if (u.kind !== 'criterion') return false
    if (u.label !== null) return true
    if (u.source === 'item') return true
    if (u.source === 'paragraph') return GIVEN_WHEN.test(fold(unitBody(u)).replace(/^[\d.)\s*]+/, ''))
    return false
  }
  const groups = new Map<number, Unit[]>()
  const rootOf = new Map<number, number>()
  for (const u of doc.units as Unit[]) {
    const parentRoot = u.parent !== null ? rootOf.get(u.parent) : undefined
    if (parentRoot !== undefined && u.label === null) {
      rootOf.set(u.index, parentRoot)
      groups.get(parentRoot)?.push(u)
      continue
    }
    if (!eligible(u)) continue
    rootOf.set(u.index, u.index)
    groups.set(u.index, [u])
  }
  return groups
}

function compoundCriterion(ctx: RuleContext): void {
  const rule = ctx.rule('structure.compound-criterion')
  if (!rule) return
  const voc = vocab(ctx.dict)
  const window = Number(ctx.param(rule, 'window', 4))
  const scenarioResults = ctx.param<boolean>(rule, 'scenarioResults', false) === true
  const thenRe = phraseRegex(list(ctx, rule, 'thenWords'))
  const { doc } = ctx

  for (const [rootIndex, members] of criterionRoots(doc)) {
    const root = doc.units[rootIndex] as Unit
    const rootText = masked(root)
    const thens: number[][] = []
    if (thenRe) {
      thenRe.lastIndex = root.bodyStart
      let m: RegExpExecArray | null
      while ((m = thenRe.exec(rootText)) !== null) thens.push([m.index, m.index + m[0].length])
    }
    const scenario = thens.length > 0
    let reason: string | null = null
    let first: [Unit, number, number] | null = null
    let second: [Unit, number, number] | null = null

    if (thens.length >= 2) {
      const [a, b] = thens as [number[], number[]]
      const sentence = (start: number, limit: number) => {
        const stop = SENTENCE_END.exec(rootText.slice(start, limit))
        return stop ? start + stop.index : limit
      }
      reason = 'actions'
      first = [root, a[0] as number, sentence(a[0] as number, b[0] as number)]
      second = [root, b[0] as number, sentence(b[0] as number, rootText.length)]
    }

    if (!reason) {
      const found: Target[] = []
      for (const u of members) {
        const text = u === root ? rootText : masked(u)
        const from = u === root && scenario ? ((thens[0] as number[])[1] as number) : u.bodyStart
        found.push(...targets(ctx, voc, u, text, from))
      }
      const a = found[0]
      const b = a ? found.find((t) => t.key !== a.key) : undefined
      if (a && b) {
        reason = 'figures'
        first = [doc.units[a.unit] as Unit, a.start, a.end]
        second = [doc.units[b.unit] as Unit, b.start, b.end]
      }
    }

    if (!reason && (!scenario || scenarioResults)) {
      for (const u of members) {
        const text = u === root ? rootText : masked(u)
        const from = u === root && scenario ? ((thens[0] as number[])[1] as number) : u.bodyStart
        const hit = compoundResult(text, from, voc, window)
        if (!hit) continue
        reason = 'results'
        first = [u, hit.first[0], hit.first[1]]
        second = [u, hit.second[0], hit.second[1]]
        break
      }
    }

    if (!reason || !first || !second) continue
    const snippet = ([u, s, e]: [Unit, number, number]) => clip(u.text.slice(s, e).replace(/^[\s,;]+|[\s,;]+$/g, ''), 60)
    const vars = { first: snippet(first), second: snippet(second) }
    const criterion = root.label ?? `L${root.line}`
    const subjectKey = root.label ? 'labeled' : scenario ? 'scenario' : 'unlabeled'
    const subject = ctx.phrase(rule, subjectKey, { criterion, line: root.line })
    const problem = ctx.phrase(rule, reason, vars)
    const evidence = [ctx.evidence({ unit: first[0].index, offset: first[1] })]
    const secondEvidence = ctx.evidence({ unit: second[0].index, offset: second[1] })
    if (secondEvidence.line !== evidence[0]?.line || secondEvidence.column !== evidence[0]?.column) evidence.push(secondEvidence)
    ctx.emit(rule, evidence, [root.key, reason], {
      components: { criterion, reason, ...vars },
      langVars: { es: { subject: subject.es, problem: problem.es }, en: { subject: subject.en, problem: problem.en } },
    })
  }
}
