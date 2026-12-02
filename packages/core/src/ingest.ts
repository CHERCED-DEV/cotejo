import { parseMarkdown, type Block, type Inline, type Link, type Segment, type Span } from './parse.js'
import { fold } from './text.js'
import type { Dictionary, SectionKey } from './types.js'

export type UnitKind = 'requirement' | 'criterion' | 'story' | 'question' | 'task' | 'item' | 'paragraph' | 'row'
export type UnitSource = 'item' | 'paragraph' | 'row' | 'heading'

export type Unit = {
  index: number
  key: string
  label: string | null
  unitId: string | null
  kind: UnitKind
  source: UnitSource
  line: number
  column: number
  endLine: number
  text: string
  prose: string
  foldedText: string
  foldedProse: string
  segments: Segment[]
  bodyStart: number
  section: number | null
  parent: number | null
  links: Link[]
  code: Span[]
  strong: Span[]
}

export type Section = {
  index: number
  depth: number
  title: string
  line: number
  column: number
  slugs: string[]
  parent: number | null
  key: SectionKey | null
  units: number[]
  codeBlocks: number
  children: number[]
}

export type TableCell = { text: string; code: boolean }
export type TableInfo = { index: number; line: number; column: number; section: number | null; header: TableCell[]; rows: Array<{ unit: number; cells: TableCell[] }> }
export type CodeBlockInfo = { line: number; endLine: number; info: string; section: number | null; closed: boolean }

export type GlossaryEntry = { term: string; unit: number; codeNames: string[]; acronym: boolean }
export type IdMention = { id: string; prefix: string; number: number; unit: number; offset: number }

export type DocModel = {
  path: string
  source: string
  lines: string[]
  units: Unit[]
  sections: Section[]
  tables: TableInfo[]
  codeBlocks: CodeBlockInfo[]
  anchors: Set<string>
  glossary: GlossaryEntry[]
  acronymDefs: Set<string>
  idDefs: Map<string, number[]>
  mentions: IdMention[]
  knownPrefixes: Set<string>
}

const PREFIX_KIND: Record<string, UnitKind> = {
  FR: 'requirement',
  NFR: 'requirement',
  RF: 'requirement',
  RNF: 'requirement',
  REQ: 'requirement',
  R: 'requirement',
  RQ: 'requirement',
  BR: 'requirement',
  RN: 'requirement',
  SC: 'criterion',
  AC: 'criterion',
  CA: 'criterion',
  C: 'criterion',
  CE: 'criterion',
  CR: 'criterion',
  US: 'story',
  HU: 'story',
  Q: 'question',
  P: 'question',
  OQ: 'question',
  PA: 'question',
  T: 'task',
}

const SECTION_KIND: Partial<Record<SectionKey, UnitKind>> = {
  requirements: 'requirement',
  functionalRequirements: 'requirement',
  nonFunctionalRequirements: 'requirement',
  successCriteria: 'criterion',
  acceptanceCriteria: 'criterion',
  criteria: 'criterion',
  stories: 'story',
  userScenarios: 'story',
  questions: 'question',
}

export const ID_LABEL = /^\s*([A-Z][A-Z0-9]{0,5}-\d{1,5}(?:\.\d+)?|[A-Z]{1,3}\d{3,5})(?![\p{L}\p{N}_]|-\d)/u
const LEADING_UPPER = /^\s*[A-Z]/
const ITEM_LABEL_AFTER = /^(?:\s*$|\s*[:.)\]—–-]|\s+[\p{Lu}¿¡«"])/u
const LABEL_SEP = /^[\s*:.)\]—–-]*/
const HYPHEN_ID = /(?<![\p{L}\p{N}_./#-])([A-Z][A-Z0-9]{0,5})-(\d{1,5})(?:\.\d+)?(?![\p{L}\p{N}_]|-\d)/gu
const PLAIN_ID = /(?<![\p{L}\p{N}_./#-])([A-Z]{1,3})(\d{3,5})(?![\p{L}\p{N}_])/gu
export const GIVEN_WHEN = /^(dado|given|cuando|when)\b/

export function normalizeTitle(title: string): string {
  return fold(title)
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

export function githubSlug(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, '')
    .replace(/\s/g, '-')
}

export function asciiSlug(title: string): string {
  return fold(title)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .join('-')
}

export function anchorKey(anchor: string): string {
  let a: string
  try {
    a = decodeURIComponent(anchor)
  } catch {
    a = anchor
  }
  return fold(a).replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '')
}

type SectionMatcher = { exact: Map<string, SectionKey>; prefix: Array<[string, SectionKey]> }

export function sectionMatcher(dicts: readonly Dictionary[]): SectionMatcher {
  const exact = new Map<string, SectionKey>()
  const prefix: Array<[string, SectionKey]> = []
  for (const d of dicts) {
    for (const [key, aliases] of Object.entries(d.sections) as Array<[SectionKey, readonly string[]]>) {
      for (const alias of aliases) {
        const n = normalizeTitle(alias)
        if (!n) continue
        if (!exact.has(n)) exact.set(n, key)
        if (key !== 'glossary' && key !== 'acronyms' && key !== 'title') prefix.push([n, key])
      }
    }
  }
  prefix.sort((a, b) => b[0].length - a[0].length)
  return { exact, prefix }
}

export function matchSection(title: string, m: SectionMatcher): SectionKey | null {
  const n = normalizeTitle(title)
  const hit = m.exact.get(n)
  if (hit) return hit
  for (const [alias, key] of m.prefix) if (n.startsWith(`${alias} `)) return key
  return null
}

function hash32(s: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

function concatInline(cells: readonly Inline[], sep: string): Inline {
  const out: Inline = { text: '', prose: '', segments: [], links: [], code: [], strong: [], anchors: [] }
  cells.forEach((c, k) => {
    if (k > 0) {
      out.text += sep
      out.prose += sep
    }
    const base = out.text.length
    for (const s of c.segments) out.segments.push({ at: s.at + base, line: s.line, col: s.col })
    for (const l of c.links) out.links.push({ ...l, at: l.at + base })
    for (const s of c.code) out.code.push({ start: s.start + base, end: s.end + base })
    for (const s of c.strong) out.strong.push({ start: s.start + base, end: s.end + base })
    out.anchors.push(...c.anchors)
    out.text += c.text
    out.prose += c.prose
  })
  return out
}

export function positionAt(unit: Pick<Unit, 'segments' | 'line' | 'column'>, offset: number): { line: number; column: number } {
  const segs = unit.segments
  if (segs.length === 0) return { line: unit.line, column: unit.column }
  let lo = 0
  let hi = segs.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if ((segs[mid] as Segment).at <= offset) lo = mid
    else hi = mid - 1
  }
  const s = segs[lo] as Segment
  return { line: s.line, column: s.col + Math.max(0, offset - s.at) }
}

function detectLabel(inl: Inline, mode: 'item' | 'cell' | 'paragraph', checkbox = false): { label: string; bodyStart: number } | null {
  if (!LEADING_UPPER.test(inl.text)) return null
  const m = ID_LABEL.exec(inl.text)
  if (!m) return null
  const label = m[1] as string
  const end = m[0].length
  if (mode === 'cell' && inl.text.trim() !== label) return null
  if (mode === 'paragraph') {
    const bold = inl.strong.some((s) => s.start <= m.index + 1 && s.end >= end)
    const colon = /^\s*:/.test(inl.text.slice(end))
    if (!bold && !colon) return null
  }
  if (mode === 'item' && !checkbox) {
    const bold = inl.strong.some((s) => s.start <= m.index + 1 && s.end >= end)
    const after = inl.text.slice(end)
    if (!bold && !ITEM_LABEL_AFTER.test(after)) return null
  }
  if (inl.code.some((s) => s.start < end && s.end > m.index)) return null
  const sep = LABEL_SEP.exec(inl.text.slice(end))
  return { label, bodyStart: end + (sep ? sep[0].length : 0) }
}

function referenceTables(blocks: readonly Block[]): Set<number> {
  const defined = new Set<string>()
  const tables = new Map<number, Set<string>>()
  for (const b of blocks) {
    let label: string | undefined
    if (b.kind === 'heading') label = detectLabel(b.inline, 'item')?.label
    else if (b.kind === 'item') label = detectLabel(b.inline, 'item', b.checked !== null)?.label
    else if (b.kind === 'paragraph') label = b.inline.text.trim().length > 0 ? detectLabel(b.inline, 'paragraph')?.label : undefined
    else if (b.kind === 'row') {
      const ids = tables.get(b.table)
      if (!ids) {
        tables.set(b.table, new Set())
        continue
      }
      const first = b.cells[0]
      const id = first ? detectLabel(first, 'cell')?.label : undefined
      if (id) ids.add(id)
      continue
    }
    if (label) defined.add(label)
  }
  const out = new Set<number>()
  for (const [table, ids] of tables) {
    if (ids.size === 0) continue
    let known = 0
    for (const id of ids) if (defined.has(id)) known++
    if (known * 2 > ids.size) out.add(table)
    else for (const id of ids) defined.add(id)
  }
  return out
}

function glossaryTerm(u: Unit, cells: readonly string[] | null): string | null {
  if (cells) {
    const first = (cells[0] ?? '').trim()
    return first && !ID_LABEL.test(first) ? first : (cells[1] ?? '').trim() || null
  }
  const strongAtStart = u.strong.find((s) => s.start <= 1)
  if (strongAtStart) {
    const t = u.text.slice(strongAtStart.start, strongAtStart.end).replace(/[:\s]+$/, '').trim()
    if (t) return t
  }
  const m = /^(.{1,60}?)\s*(?::|\s[—–-]\s)/u.exec(u.text)
  if (m && (m[1] as string).split(/\s+/).length <= 6) return (m[1] as string).trim()
  return null
}

const ACRONYM_SHAPE = /^\p{Lu}[\p{Lu}\d]*\p{Lu}s?$/u
const INLINE_DEF_AFTER = /(?<=\p{L}{2}\s)\((\p{Lu}[\p{Lu}\d]*\p{Lu})s?\)/gu
const INLINE_DEF_BEFORE = /(?<![\p{L}\p{N}])(\p{Lu}[\p{Lu}\d]*\p{Lu})s?\s\((?=\p{L}[^)\s]*\s[^)]+\))/gu

export function ingest(source: string, path: string, dicts: readonly Dictionary[]): DocModel {
  const parsed = parseMarkdown(source)
  const matcher = sectionMatcher(dicts)
  const units: Unit[] = []
  const sections: Section[] = []
  const anchors = new Set<string>()
  const slugCount = new Map<string, number>()
  const blockToUnit = new Map<number, number>()
  const rowCells = new Map<number, string[]>()
  const sectionStack: number[] = []
  const seenTables = new Set<number>()
  const mentionTables = referenceTables(parsed.blocks)
  const keyCount = new Map<string, number>()
  const tables: TableInfo[] = []
  const tableByIndex = new Map<number, TableInfo>()
  const codeBlocks: CodeBlockInfo[] = []
  const toCell = (c: Inline): TableCell => ({ text: c.text, code: c.code.some((s) => s.start <= c.text.length - c.text.trimStart().length) })

  const currentSection = () => (sectionStack.length > 0 ? (sectionStack[sectionStack.length - 1] as number) : null)

  const sectionKeyChain = (s: number | null): SectionKey | null => {
    let cur = s
    while (cur !== null) {
      const sec = sections[cur] as Section
      if (sec.key && sec.key !== 'title') return sec.key
      cur = sec.parent
    }
    return null
  }

  const addUnit = (inl: Inline, source: UnitSource, kindHint: UnitKind, labelMode: 'item' | 'cell' | 'paragraph' | null, line: number, col: number, endLine: number, parentBlock: number | null, labelInline?: Inline, checkbox = false) => {
    const lab = labelMode ? detectLabel(labelInline ?? inl, labelMode, checkbox) : null
    const label = lab?.label ?? null
    const parent = parentBlock !== null ? (blockToUnit.get(parentBlock) ?? null) : null
    const section = currentSection()
    let kind: UnitKind = kindHint
    if (label) {
      const prefix = /^[A-Z]+/.exec(label)?.[0] ?? ''
      kind = PREFIX_KIND[prefix] ?? (kindHint === 'row' ? 'row' : 'item')
    }
    if (!label || kind === 'item' || kind === 'row') {
      const fromSection = SECTION_KIND[sectionKeyChain(section) as SectionKey]
      if (fromSection) {
        kind = fromSection
        if (fromSection === 'story' && GIVEN_WHEN.test(fold(inl.text.slice(lab?.bodyStart ?? 0).replace(/^[\d.)\s*]+/, '')))) kind = 'criterion'
      }
    }
    const index = units.length
    const baseKey = label ?? `U-${hash32(inl.text)}`
    const n = (keyCount.get(baseKey) ?? 0) + 1
    keyCount.set(baseKey, n)
    const unitId = label ?? (parent !== null ? (units[parent] as Unit).unitId : null)
    units.push({
      index,
      key: n === 1 ? baseKey : `${baseKey}#${n}`,
      label,
      unitId,
      kind,
      source,
      line,
      column: col,
      endLine,
      text: inl.text,
      prose: inl.prose,
      foldedText: fold(inl.text),
      foldedProse: fold(inl.prose),
      segments: inl.segments,
      bodyStart: lab?.bodyStart ?? 0,
      section,
      parent,
      links: inl.links,
      code: inl.code,
      strong: inl.strong,
    })
    if (section !== null) (sections[section] as Section).units.push(index)
    for (const a of inl.anchors) anchors.add(anchorKey(a))
    return index
  }

  parsed.blocks.forEach((b, bi) => {
    if (b.kind === 'heading') {
      while (sectionStack.length > 0 && (sections[sectionStack[sectionStack.length - 1] as number] as Section).depth >= b.depth) sectionStack.pop()
      const title = b.inline.text.trim()
      const gh = githubSlug(title)
      const seen = slugCount.get(gh) ?? 0
      slugCount.set(gh, seen + 1)
      const slugs = [seen === 0 ? gh : `${gh}-${seen}`, asciiSlug(title)]
      for (const s of slugs) anchors.add(anchorKey(s))
      for (const a of b.inline.anchors) anchors.add(anchorKey(a))
      const parent = currentSection()
      const index = sections.length
      const key = b.depth === 1 && sections.every((s) => s.depth !== 1) ? (matchSection(title, matcher) ?? 'title') : matchSection(title, matcher)
      sections.push({ index, depth: b.depth, title, line: b.line, column: b.col, slugs, parent, key, units: [], codeBlocks: 0, children: [] })
      if (parent !== null) (sections[parent] as Section).children.push(index)
      sectionStack.push(index)
      const lab = detectLabel(b.inline, 'paragraph') ?? detectLabel(b.inline, 'item')
      if (lab) addUnit(b.inline, 'heading', 'item', 'item', b.line, b.col, b.line, null)
      return
    }
    if (b.kind === 'code') {
      const s = currentSection()
      if (s !== null) (sections[s] as Section).codeBlocks++
      codeBlocks.push({ line: b.line, endLine: b.endLine, info: b.info, section: s, closed: b.endLine > b.line })
      return
    }
    if (b.kind === 'html') {
      for (const a of b.anchors) anchors.add(anchorKey(a))
      return
    }
    if (b.kind === 'row') {
      if (!seenTables.has(b.table)) {
        seenTables.add(b.table)
        const info: TableInfo = { index: b.table, line: b.line, column: b.col, section: currentSection(), header: b.cells.map(toCell), rows: [] }
        tables.push(info)
        tableByIndex.set(b.table, info)
        return
      }
      const cellsText = b.cells.map((c) => c.text)
      const firstCell = b.cells[0]
      const combined = concatInline(b.cells, ' | ')
      const idx = addUnit(combined, 'row', 'row', firstCell && !mentionTables.has(b.table) ? 'cell' : null, b.line, b.col, b.line, b.parentItem, firstCell)
      tableByIndex.get(b.table)?.rows.push({ unit: idx, cells: b.cells.map(toCell) })
      if (firstCell && (units[idx] as Unit).label) {
        const u = units[idx] as Unit
        u.bodyStart = firstCell.text.length + 3
      }
      rowCells.set(idx, cellsText)
      return
    }
    if (b.kind === 'item') {
      const idx = addUnit(b.inline, 'item', 'item', 'item', b.line, b.col, b.endLine, b.parentItem, undefined, b.checked !== null)
      blockToUnit.set(bi, idx)
      return
    }
    if (b.inline.text.trim().length === 0) return
    addUnit(b.inline, 'paragraph', 'paragraph', 'paragraph', b.line, b.col, b.endLine, b.parentItem)
  })

  const idDefs = new Map<string, number[]>()
  for (const u of units) {
    if (!u.label) continue
    const list = idDefs.get(u.label)
    if (list) list.push(u.index)
    else idDefs.set(u.label, [u.index])
  }
  const knownPrefixes = new Set<string>()
  for (const id of idDefs.keys()) knownPrefixes.add(/^[A-Z]+/.exec(id)?.[0] ?? id)

  const mentions: IdMention[] = []
  for (const u of units) {
    for (const re of [HYPHEN_ID, PLAIN_ID]) {
      re.lastIndex = 0
      let m: RegExpExecArray | null
      while ((m = re.exec(u.prose)) !== null) {
        const id = m[0]
        if (u.label === id && m.index < u.bodyStart) continue
        const prefix = m[1] as string
        if (re === PLAIN_ID && !knownPrefixes.has(prefix)) continue
        mentions.push({ id, prefix, number: Number(m[2]), unit: u.index, offset: m.index })
      }
    }
  }

  const glossary: GlossaryEntry[] = []
  const acronymDefs = new Set<string>()
  for (const u of units) {
    let s = u.section
    let key: SectionKey | null = null
    while (s !== null) {
      const sec = sections[s] as Section
      if (sec.key === 'glossary' || sec.key === 'acronyms') {
        key = sec.key
        break
      }
      s = sec.parent
    }
    if (key) {
      const term = glossaryTerm(u, rowCells.get(u.index) ?? null)
      if (term) {
        const acronym = ACRONYM_SHAPE.test(term) || key === 'acronyms'
        glossary.push({ term, unit: u.index, codeNames: u.code.map((c) => u.text.slice(c.start, c.end)), acronym })
        if (ACRONYM_SHAPE.test(term)) acronymDefs.add(term.replace(/s$/, ''))
        const inner = /\((\p{Lu}[\p{Lu}\d]*\p{Lu})\)/u.exec(term)
        if (inner) acronymDefs.add(inner[1] as string)
      }
    }
    if (u.prose.includes('(')) {
      for (const re of [INLINE_DEF_AFTER, INLINE_DEF_BEFORE]) {
        re.lastIndex = 0
        for (const m of u.prose.matchAll(re)) acronymDefs.add(m[1] as string)
      }
    }
  }

  return { path, source, lines: parsed.lines, units, sections, tables, codeBlocks, anchors, glossary, acronymDefs, idDefs, mentions, knownPrefixes }
}

export function unitBody(u: Unit): string {
  return u.text.slice(u.bodyStart).trim()
}

export function unitProseBody(u: Unit): string {
  return u.prose.slice(u.bodyStart)
}

