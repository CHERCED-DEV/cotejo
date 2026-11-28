import type { Dictionary, Lang } from './types.js'

const foldCache = new Map<string, string>()

function foldChar(ch: string): string {
  let f = foldCache.get(ch)
  if (f === undefined) {
    const stripped = ch.normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase()
    f = stripped.length === 1 ? stripped : ch.toLowerCase().length === 1 ? ch.toLowerCase() : ch
    foldCache.set(ch, f)
  }
  return f
}

export function fold(text: string): string {
  let ascii = true
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) > 127) {
      ascii = false
      break
    }
  }
  if (ascii) return text.toLowerCase()
  let out = ''
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    if (c < 128) {
      out += c >= 65 && c <= 90 ? String.fromCharCode(c + 32) : text[i]
    } else if (c >= 0xd800 && c <= 0xdbff) {
      out += text.slice(i, i + 2)
      i++
    } else {
      out += foldChar(text[i] as string)
    }
  }
  return out
}

export function foldPattern(source: string): string {
  let out = ''
  for (let i = 0; i < source.length; i++) {
    const ch = source[i] as string
    if (ch === '\\') {
      const next = source[i + 1] ?? ''
      if ((next === 'p' || next === 'P') && source[i + 2] === '{') {
        const end = source.indexOf('}', i + 3)
        out += source.slice(i, end + 1)
        i = end
      } else {
        out += ch + next
        i++
      }
      continue
    }
    if (ch === ' ') {
      out += '\\s+'
      continue
    }
    out += fold(ch)
  }
  return out
}

export const LETTER_BEFORE = '(?<![\\p{L}\\p{N}])'
export const LETTER_AFTER = '(?![\\p{L}\\p{N}])'

export function phraseRegex(tokens: readonly string[]): RegExp | null {
  const parts = tokens.filter((t) => t.trim().length > 0).map((t) => foldPattern(t.trim()))
  if (parts.length === 0) return null
  parts.sort((a, b) => b.length - a.length)
  return new RegExp(`${LETTER_BEFORE}(?:${parts.join('|')})${LETTER_AFTER}`, 'gu')
}

export type TokenKind = 'id' | 'num' | 'word' | 'punct'
export type Token = { kind: TokenKind; value: string; start: number; end: number }

const TOKEN_RE = /([a-z][a-z0-9]{0,7}-\d+(?:\.\d+)*[a-z]?|[a-z]{1,4}\d{2,}[a-z]?)|(\d+(?:[.,]\d+)*)|([\p{L}\p{N}_]+(?:['’][\p{L}]+)?)|([^\s\p{L}\p{N}])/gu

export function tokenize(folded: string): Token[] {
  const out: Token[] = []
  TOKEN_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = TOKEN_RE.exec(folded)) !== null) {
    const kind: TokenKind = m[1] ? 'id' : m[2] ? 'num' : m[3] ? 'word' : 'punct'
    out.push({ kind, value: m[0], start: m.index, end: m.index + m[0].length })
  }
  return out
}

export function normalizeForCompare(text: string): string {
  return tokenize(fold(text))
    .filter((t) => t.kind !== 'punct')
    .map((t) => t.value)
    .join(' ')
}

export function parseNumber(raw: string, lang: Lang): number | null {
  const hasDot = raw.includes('.')
  const hasComma = raw.includes(',')
  let s = raw
  if (hasDot && hasComma) {
    const lastDot = raw.lastIndexOf('.')
    const lastComma = raw.lastIndexOf(',')
    const decimal = lastDot > lastComma ? '.' : ','
    const thousands = decimal === '.' ? ',' : '.'
    s = raw.split(thousands).join('').replace(decimal, '.')
  } else if (hasDot || hasComma) {
    const sep = hasDot ? '.' : ','
    const groups = raw.split(sep)
    const thousandsStyle = groups.length > 1 && groups.slice(1).every((g) => g.length === 3) && (groups[0] as string).length <= 3
    const decimalSep = lang === 'es' ? ',' : '.'
    if (groups.length > 2 && !thousandsStyle) return null
    if (thousandsStyle && (sep !== decimalSep || groups.length > 2)) s = groups.join('')
    else if (groups.length === 2) s = groups.join('.')
    else s = groups.join('')
  }
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

const ES_MARKERS = new Set(['de', 'la', 'que', 'el', 'en', 'los', 'del', 'las', 'por', 'para', 'con', 'una', 'se', 'debe', 'deben', 'es', 'como', 'pero', 'sin', 'cuando'])
const EN_MARKERS = new Set(['the', 'of', 'and', 'to', 'is', 'that', 'for', 'with', 'must', 'shall', 'be', 'on', 'are', 'should', 'when', 'it', 'as', 'this', 'by', 'from'])

export function detectLang(text: string): Lang {
  const sample = fold(text.slice(0, 60_000))
  let es = 0
  let en = 0
  for (const m of sample.matchAll(/[a-z]+/g)) {
    const w = m[0]
    if (ES_MARKERS.has(w)) es++
    else if (EN_MARKERS.has(w)) en++
  }
  return en > es ? 'en' : 'es'
}

export function estimateTokens(text: string): number {
  let n = 0
  for (const m of text.matchAll(/[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu)) {
    const len = m[0].length
    n += /[\p{L}\p{N}]/u.test(m[0]) ? Math.max(1, Math.ceil(len / 4)) : 1
  }
  return n
}

export function foldedSet(words: readonly string[]): Set<string> {
  return new Set(words.map((w) => fold(w.trim())).filter(Boolean))
}

export type LexiconSets = {
  stopwords: Set<string>
  negations: Set<string>
  modals: Set<string>
  dimensionWords: Set<string>
  labelWords: Set<string>
  units: Map<string, { dimension: string; factor: number }>
}

export function lexiconSets(dicts: readonly Dictionary[]): LexiconSets {
  const all = (pick: (d: Dictionary) => readonly string[]) => foldedSet(dicts.flatMap(pick))
  const units = new Map<string, { dimension: string; factor: number }>()
  for (const d of dicts) for (const [k, v] of Object.entries(d.units)) units.set(fold(k), v)
  return {
    stopwords: all((d) => d.stopwords),
    negations: all((d) => d.negations),
    modals: all((d) => d.modals),
    dimensionWords: all((d) => d.dimensionWords),
    labelWords: all((d) => d.labelWords),
    units,
  }
}

const ABBREVIATIONS = new Set(['ej', 'p', 'sr', 'sra', 'dr', 'dra', 'vs', 'e.g', 'i.e', 'ee', 'uu', 'num', 'art', 'cap', 'fig', 'aprox', 'pag', 'vol', 'ed'])

export function sentenceSpans(text: string): Array<[number, number]> {
  const spans: Array<[number, number]> = []
  let start = 0
  const re = /[.!?](?=\s+["«(¿¡[]?\p{Lu})/gu
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) !== null) {
    const end = m.index + 1
    const before = /([\p{L}.]+)$/u.exec(text.slice(Math.max(start, end - 12), end - 1))
    const word = before ? fold(before[1] as string) : ''
    if (word && ABBREVIATIONS.has(word)) continue
    spans.push([start, end])
    start = end
    while (start < text.length && /\s/.test(text[start] as string)) start++
  }
  if (start < text.length) spans.push([start, text.length])
  return spans.filter(([a, b]) => b - a > 0 && text.slice(a, b).trim().length > 0)
}
