export type Segment = { at: number; line: number; col: number }
export type Link = { url: string; line: number; col: number; at: number }
export type Span = { start: number; end: number }

export type Inline = {
  text: string
  prose: string
  segments: Segment[]
  links: Link[]
  code: Span[]
  strong: Span[]
  anchors: string[]
}

export type Block =
  | { kind: 'heading'; depth: number; line: number; col: number; inline: Inline }
  | { kind: 'paragraph'; line: number; col: number; endLine: number; inline: Inline; parentItem: number | null; quote: boolean }
  | {
      kind: 'item'
      line: number
      col: number
      endLine: number
      inline: Inline
      depth: number
      ordered: boolean
      checked: boolean | null
      parentItem: number | null
    }
  | { kind: 'row'; line: number; col: number; cells: Inline[]; table: number; parentItem: number | null }
  | { kind: 'code'; line: number; endLine: number; info: string }
  | { kind: 'html'; line: number; anchors: string[] }

export type ParsedMarkdown = { blocks: Block[]; lines: string[] }

type Part = { s: string; line: number; col: number }

class InlineBuilder {
  text = ''
  prose = ''
  segments: Segment[] = []
  links: Link[] = []
  code: Span[] = []
  strong: Span[] = []
  anchors: string[] = []
  private lastLine = -1
  private lastCol = -1

  emit(s: string, line: number, col: number, masked: boolean) {
    if (s.length === 0) return
    if (line !== this.lastLine || col !== this.lastCol + 1) this.segments.push({ at: this.text.length, line, col })
    this.lastLine = line
    this.lastCol = col + s.length - 1
    this.text += s
    this.prose += masked ? ' '.repeat(s.length) : s
  }

  space(line: number, col: number) {
    this.segments.push({ at: this.text.length, line, col })
    this.lastLine = -1
    this.text += ' '
    this.prose += ' '
  }

  build(): Inline {
    return { text: this.text, prose: this.prose, segments: this.segments, links: this.links, code: this.code, strong: this.strong, anchors: this.anchors }
  }
}

const PUNCT = /[\s!-/:-@[-`{-~\p{P}\p{S}]/u
const ANCHOR_ATTR = /\b(?:id|name)\s*=\s*["']([^"']+)["']/gi

function isPunctOrSpace(ch: string | undefined): boolean {
  return ch === undefined || PUNCT.test(ch)
}

function findClosingBracket(s: string, from: number): number {
  let depth = 0
  for (let i = from; i < s.length; i++) {
    const ch = s[i]
    if (ch === '\\') {
      i++
      continue
    }
    if (ch === '[') depth++
    else if (ch === ']') {
      depth--
      if (depth === 0) return i
    } else if (ch === '`') {
      const run = /^`+/.exec(s.slice(i))?.[0] ?? '`'
      const close = s.indexOf(run, i + run.length)
      if (close !== -1) i = close + run.length - 1
    }
  }
  return -1
}

const SPECIAL = /[\\`![<h*_~]/g

function inlineLine(b: InlineBuilder, s: string, line: number, col: number, masked = false) {
  let i = 0
  let strongOpen = -1
  while (i < s.length) {
    SPECIAL.lastIndex = i
    const next = SPECIAL.exec(s)
    const j = next ? next.index : s.length
    if (j > i) {
      b.emit(s.slice(i, j), line, col + i, masked)
      i = j
      if (i >= s.length) break
    }
    const ch = s[i] as string
    const c = col + i
    if (ch === '\\' && i + 1 < s.length && /[!-/:-@[-`{-~]/.test(s[i + 1] as string)) {
      b.emit(s[i + 1] as string, line, c + 1, masked)
      i += 2
      continue
    }
    if (ch === '`') {
      const run = /^`+/.exec(s.slice(i))?.[0] as string
      const close = s.indexOf(run, i + run.length)
      if (close !== -1 && s[close + run.length] !== '`') {
        let inner = s.slice(i + run.length, close)
        let off = i + run.length
        if (inner.length > 2 && inner.startsWith(' ') && inner.endsWith(' ')) {
          inner = inner.slice(1, -1)
          off++
        }
        const start = b.text.length
        b.emit(inner, line, col + off, true)
        b.code.push({ start, end: b.text.length })
        i = close + run.length
        continue
      }
      b.emit(run, line, c, masked)
      i += run.length
      continue
    }
    if ((ch === '!' && s[i + 1] === '[') || ch === '[') {
      const open = ch === '!' ? i + 1 : i
      const close = findClosingBracket(s, open)
      if (close !== -1) {
        const after = s.slice(close + 1)
        const inlineLink = /^\(\s*<?([^)\s>]*)>?(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*\)/.exec(after)
        const refLink = /^\[([^\]]*)\]/.exec(after)
        if (inlineLink || refLink) {
          if (inlineLink && ch === '[') b.links.push({ url: inlineLink[1] ?? '', line, col: c, at: b.text.length })
          inlineLine(b, s.slice(open + 1, close), line, col + open + 1, masked)
          i = close + 1 + (inlineLink ? inlineLink[0].length : (refLink as RegExpExecArray)[0].length)
          continue
        }
      }
    }
    if (ch === '<') {
      const auto = /^<((?:https?|mailto|ftp):[^\s>]+)>/i.exec(s.slice(i))
      if (auto) {
        b.emit(auto[1] as string, line, c + 1, true)
        i += auto[0].length
        continue
      }
      const tag = /^<\/?[A-Za-z][A-Za-z0-9-]*(?:\s[^<>]*)?\/?>/.exec(s.slice(i))
      if (tag) {
        for (const m of tag[0].matchAll(ANCHOR_ATTR)) b.anchors.push(m[1] as string)
        i += tag[0].length
        continue
      }
      const comment = /^<!--.*?-->/.exec(s.slice(i))
      if (comment) {
        i += comment[0].length
        continue
      }
    }
    if (ch === 'h' && /^https?:\/\/\S/.test(s.slice(i, i + 9))) {
      const url = /^https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"»]/.exec(s.slice(i))
      if (url) {
        b.emit(url[0], line, c, true)
        i += url[0].length
        continue
      }
    }
    if (ch === '*' || ch === '_' || ch === '~') {
      const run = new RegExp(`^\\${ch}+`).exec(s.slice(i))?.[0] as string
      const prev = s[i - 1]
      const next = s[i + run.length]
      const leftFlank = !/\s/.test(next ?? ' ') && (!isPunctOrSpace(next) || isPunctOrSpace(prev))
      const rightFlank = !/\s/.test(prev ?? ' ') && (!isPunctOrSpace(prev) || isPunctOrSpace(next))
      const intraword = ch === '_' && prev !== undefined && next !== undefined && /[\p{L}\p{N}]/u.test(prev) && /[\p{L}\p{N}]/u.test(next)
      if ((ch !== '~' || run.length >= 2) && !intraword && (leftFlank || rightFlank)) {
        if (run.length >= 2 && ch !== '~') {
          if (leftFlank && strongOpen === -1) strongOpen = b.text.length
          else if (rightFlank && strongOpen !== -1) {
            b.strong.push({ start: strongOpen, end: b.text.length })
            strongOpen = -1
          }
        }
        i += run.length
        continue
      }
      b.emit(run, line, c, masked)
      i += run.length
      continue
    }
    b.emit(ch, line, c, masked)
    i++
  }
}

export function inline(parts: readonly Part[]): Inline {
  const b = new InlineBuilder()
  parts.forEach((p, k) => {
    if (k > 0) b.space(p.line, p.col)
    inlineLine(b, p.s, p.line, p.col)
  })
  return b.build()
}

function expandTabs(line: string): string {
  if (!line.includes('\t')) return line
  let out = ''
  for (const ch of line) {
    if (ch === '\t') out += ' '.repeat(4 - (out.length % 4))
    else out += ch
  }
  return out
}

function splitCells(content: string): Array<{ s: string; off: number }> {
  const cells: Array<{ s: string; off: number }> = []
  let start = 0
  let inCode = false
  const s = content
  let i = 0
  if (s.startsWith('|')) {
    start = 1
    i = 1
  }
  for (; i < s.length; i++) {
    const ch = s[i]
    if (ch === '\\') {
      i++
      continue
    }
    if (ch === '`') inCode = !inCode
    if (ch === '|' && !inCode) {
      cells.push({ s: s.slice(start, i), off: start })
      start = i + 1
    }
  }
  const tail = s.slice(start)
  if (tail.trim().length > 0 || !s.trimEnd().endsWith('|')) cells.push({ s: tail, off: start })
  return cells.map((c) => {
    const lead = c.s.length - c.s.trimStart().length
    return { s: c.s.trim(), off: c.off + lead }
  })
}

const DELIM_ROW = /^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/
const LIST_MARKER = /^([-+*]|\d{1,9}[.)])(\s+|$)/
const ATX = /^(#{1,6})(?:[ \t]+|$)/
const FENCE = /^(`{3,}|~{3,})(.*)$/
const HR = /^([-*_])(?:[ \t]*\1){2,}[ \t]*$/
const SETEXT = /^(=+|-+)[ \t]*$/

export function parseMarkdown(source: string): ParsedMarkdown {
  const lines = source.split(/\r\n|\n|\r/)
  const blocks: Block[] = []
  type Open = { indent: number; contentCol: number; block: number }
  const stack: Open[] = []
  let para: { parts: Part[]; quote: boolean; parentItem: number | null } | null = null
  let item: { block: number; parts: Part[] } | null = null
  let fence: { ch: string; len: number } | null = null
  let fenceBlock = -1
  let inComment = false
  let tableIndex = -1
  let tableActive = false
  let lastBlank = true
  let tableCount = 0

  const flushPara = () => {
    if (para && para.parts.length > 0) {
      const first = para.parts[0] as Part
      const last = para.parts[para.parts.length - 1] as Part
      blocks.push({ kind: 'paragraph', line: first.line, col: first.col, endLine: last.line, inline: inline(para.parts), parentItem: para.parentItem, quote: para.quote })
    }
    para = null
  }
  const flushItem = () => {
    if (item) {
      const blk = blocks[item.block]
      if (blk && blk.kind === 'item') {
        blk.inline = inline(item.parts)
        const last = item.parts[item.parts.length - 1]
        if (last) blk.endLine = last.line
      }
    }
    item = null
  }
  const flushAll = () => {
    flushPara()
    flushItem()
  }
  const currentParent = () => (stack.length > 0 ? (stack[stack.length - 1] as Open).block : null)

  let start = 0
  if (lines[0]?.trim() === '---') {
    for (let k = 1; k < lines.length; k++) {
      const t = lines[k]?.trim()
      if (t === '---' || t === '...') {
        start = k + 1
        break
      }
    }
  }

  for (let i = start; i < lines.length; i++) {
    const raw = expandTabs(lines[i] as string)
    const lineNo = i + 1
    if (fence) {
      const t = raw.trimStart()
      if (t.startsWith(fence.ch.repeat(fence.len)) && /^(`+|~+)\s*$/.test(t)) {
        const blk = blocks[fenceBlock]
        if (blk && blk.kind === 'code') blk.endLine = lineNo
        fence = null
      }
      continue
    }
    if (inComment) {
      if (raw.includes('-->')) inComment = false
      continue
    }
    const indent = raw.length - raw.trimStart().length
    const content = raw.trimStart()
    if (content.length === 0) {
      flushAll()
      tableActive = false
      lastBlank = true
      continue
    }
    if (lastBlank) {
      while (stack.length > 0 && indent < (stack[stack.length - 1] as Open).contentCol) stack.pop()
    }
    const col = indent + 1
    const lazy = !lastBlank && (para !== null || item !== null)

    const fm = FENCE.exec(content)
    if (fm && !(fm[1]?.startsWith('`') && (fm[2] ?? '').includes('`'))) {
      flushAll()
      fence = { ch: (fm[1] as string)[0] as string, len: (fm[1] as string).length }
      fenceBlock = blocks.length
      blocks.push({ kind: 'code', line: lineNo, endLine: lineNo, info: (fm[2] ?? '').trim() })
      lastBlank = false
      continue
    }
    if (content.startsWith('<!--')) {
      flushAll()
      if (!content.includes('-->')) inComment = true
      lastBlank = false
      continue
    }
    if (SETEXT.test(content) && para && !item && indent < 4) {
      const p = para as { parts: Part[] }
      const first = p.parts[0] as Part
      blocks.push({ kind: 'heading', depth: content.startsWith('=') ? 1 : 2, line: first.line, col: first.col, inline: inline(p.parts) })
      para = null
      stack.length = 0
      lastBlank = false
      continue
    }
    const atx = ATX.exec(content)
    if (atx && indent < 4) {
      flushAll()
      stack.length = 0
      tableActive = false
      const depth = (atx[1] as string).length
      let text = content.slice(atx[0].length)
      text = text.replace(/[ \t]+#+[ \t]*$/, '').replace(/^#+[ \t]*$/, '')
      const anchorMatch = /\s*\{#([^}\s]+)\}\s*$/.exec(text)
      const explicit: string[] = []
      if (anchorMatch) {
        explicit.push(anchorMatch[1] as string)
        text = text.slice(0, anchorMatch.index)
      }
      const inl = inline([{ s: text.trimEnd(), line: lineNo, col: col + atx[0].length }])
      inl.anchors.push(...explicit)
      blocks.push({ kind: 'heading', depth, line: lineNo, col, inline: inl })
      lastBlank = false
      continue
    }
    if (HR.test(content) && indent < 4) {
      flushAll()
      lastBlank = false
      continue
    }
    if (/^<\/?[A-Za-z][A-Za-z0-9-]*(\s|>|\/>|$)/.test(content) && !lazy) {
      flushAll()
      const anchors = [...content.matchAll(ANCHOR_ATTR)].map((m) => m[1] as string)
      blocks.push({ kind: 'html', line: lineNo, anchors })
      lastBlank = false
      continue
    }
    const nextLine = lines[i + 1] !== undefined ? expandTabs(lines[i + 1] as string).trim() : ''
    const startsTable = content.includes('|') && (tableActive || (DELIM_ROW.test(nextLine) && nextLine.includes('-') && !DELIM_ROW.test(content)))
    if (startsTable) {
      if (!tableActive) {
        flushAll()
        tableActive = true
        tableIndex = tableCount++
      }
      if (DELIM_ROW.test(content) && content.includes('-')) {
        lastBlank = false
        continue
      }
      const cells = splitCells(content).map((cell) => inline([{ s: cell.s, line: lineNo, col: col + cell.off }]))
      blocks.push({ kind: 'row', line: lineNo, col, cells, table: tableIndex, parentItem: currentParent() })
      lastBlank = false
      continue
    }
    tableActive = false
    const quote = /^>[ ]?/.exec(content)
    if (quote) {
      const rest = content.slice(quote[0].length)
      const restCol = col + quote[0].length
      if (para && (para as { quote: boolean }).quote && !lastBlank) para.parts.push({ s: rest, line: lineNo, col: restCol })
      else {
        flushAll()
        if (rest.trim().length > 0) para = { parts: [{ s: rest, line: lineNo, col: restCol }], quote: true, parentItem: currentParent() }
      }
      lastBlank = rest.trim().length === 0
      continue
    }
    const lm = LIST_MARKER.exec(content)
    const top = stack[stack.length - 1]
    const emptyMarker = lm !== null && content.slice(lm[0].length).trim().length === 0
    const insideItem = item !== null && top !== undefined && indent >= top.contentCol
    const continuesText = (para !== null && item === null) || insideItem
    const cannotInterrupt = lazy && continuesText && (emptyMarker || (/^\d/.test(content) && !/^1[.)]/.test(content)))
    if (lm && !cannotInterrupt) {
      flushAll()
      while (stack.length > 0 && indent < (stack[stack.length - 1] as Open).contentCol) stack.pop()
      const marker = lm[1] as string
      let spaces = (lm[2] as string).length
      if (spaces > 4) spaces = 1
      const contentCol = indent + marker.length + Math.max(spaces, 1)
      let rest = content.slice(lm[0].length)
      let restCol = col + lm[0].length
      let checked: boolean | null = null
      const box = /^\[([ xX])\][ \t]+/.exec(rest)
      if (box) {
        checked = box[1] !== ' '
        rest = rest.slice(box[0].length)
        restCol += box[0].length
      }
      const block = blocks.length
      blocks.push({ kind: 'item', line: lineNo, col: restCol, endLine: lineNo, inline: inline([]), depth: stack.length, ordered: /\d/.test(marker), checked, parentItem: currentParent() })
      stack.push({ indent, contentCol, block })
      item = { block, parts: rest.length > 0 ? [{ s: rest, line: lineNo, col: restCol }] : [] }
      lastBlank = false
      continue
    }
    if (item && !lastBlank) {
      item.parts.push({ s: content, line: lineNo, col })
      lastBlank = false
      continue
    }
    if (para && !lastBlank) {
      para.parts.push({ s: content, line: lineNo, col })
      lastBlank = false
      continue
    }
    if (indent >= 4 && stack.length === 0) {
      lastBlank = false
      continue
    }
    flushAll()
    para = { parts: [{ s: content, line: lineNo, col }], quote: false, parentItem: currentParent() }
    lastBlank = false
  }
  flushAll()
  return { blocks, lines }
}
