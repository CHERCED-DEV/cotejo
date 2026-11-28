import { fold } from 'cotejo-core'

export const STOP = new Set([
  'el', 'la', 'los', 'las', 'lo', 'de', 'del', 'en', 'un', 'una', 'unos', 'unas', 'que', 'y', 'o', 'u', 'a', 'al', 'con', 'por', 'para', 'se', 'su', 'sus',
  'es', 'son', 'ser', 'como', 'mas', 'sin', 'cada', 'debe', 'deben', 'puede', 'pueden', 'poder', 'pueda', 'sistema', 'sitio', 'permitir', 'tener', 'tiene',
  'the', 'and', 'of', 'to', 'in', 'on', 'for', 'with', 'by', 'is', 'are', 'be', 'it', 'as', 'at', 'or', 'an', 'must', 'should', 'can', 'will', 'this', 'that',
  'import', 'from', 'export', 'const', 'let', 'var', 'return', 'function', 'type', 'interface', 'if', 'else', 'new', 'true', 'false', 'null', 'undefined', 'default',
  'props', 'string', 'number', 'boolean', 'async', 'await', 'class', 'extends', 'void',
])

export function splitCode(text: string): string[] {
  return fold(text.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2'))
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1)
}

export function tokenize(text: string): string[] {
  return splitCode(text).filter((t) => !STOP.has(t))
}

export const processTerm = (t: string): string => t
