import type { Dictionary, Family, Lang, Profile, RuleDefinition, RuleParam, RuleSet, SectionKey, Severity, UnitDefinition } from './types.js'

const FAMILIES: readonly Family[] = ['structure', 'ids', 'references', 'glossary', 'numbers', 'language', 'duplicates', 'value-conflict', 'polarity-conflict', 'coverage']
const SEVERITIES: readonly Severity[] = ['error', 'warning', 'note']
const PROFILES: readonly Profile[] = ['speckit', 'cherced', 'breve']
const LIST_KEYS = [
  'vague',
  'subjective',
  'loopholes',
  'superlatives',
  'openEnded',
  'andOr',
  'vagueQuantifiers',
  'negations',
  'modals',
  'stopwords',
  'knownAcronyms',
  'dimensionWords',
  'labelWords',
  'pendingMarkers',
  'clarificationMarkers',
  'defaultMarkers',
  'resultVerbs',
  'comparatorsBefore',
  'comparatorsAfter',
  'determiners',
  'preverbs',
  'relativeWords',
  'conjunctions',
  'emptyMarkers',
  'fileColumns',
] as const

export type RawRuleSet = { version: string; rules: readonly unknown[]; dictionaries: Readonly<Record<Lang, unknown>> }

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const fail = (where: string, msg: string): never => {
  throw new Error(`cotejo: ${where}: ${msg}`)
}

function bilingual(v: unknown, where: string): Record<Lang, string> {
  if (!isObject(v) || typeof v.es !== 'string' || typeof v.en !== 'string') return fail(where, 'necesita textos «es» y «en»')
  return { es: v.es, en: v.en }
}

function stringList(v: unknown, where: string): string[] {
  if (v === undefined) return []
  if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) return fail(where, 'debe ser una lista de textos')
  return [...(v as string[])]
}

function param(v: unknown, where: string): RuleParam {
  if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') return v
  if (Array.isArray(v) && v.every((x) => typeof x === 'string')) return [...(v as string[])]
  return fail(where, 'parámetro no admitido')
}

export function ruleFromData(raw: unknown): RuleDefinition {
  if (!isObject(raw)) return fail('regla', 'no es un objeto')
  const id = typeof raw.id === 'string' && raw.id ? raw.id : fail('regla', 'falta «id»')
  const family = raw.family as Family
  if (!FAMILIES.includes(family)) fail(id, `familia desconocida «${String(raw.family)}»`)
  const severity = (raw.level ?? raw.severity) as Severity
  if (!SEVERITIES.includes(severity)) fail(id, `nivel desconocido «${String(raw.level ?? raw.severity)}»`)
  const kind = raw.kind === 'fact' || raw.kind === 'signal' ? raw.kind : fail(id, '«kind» debe ser fact o signal')
  const weight = typeof raw.weight === 'number' && raw.weight >= 0 && raw.weight <= 1 ? raw.weight : fail(id, '«weight» debe ser un número entre 0 y 1')
  const profiles = raw.profiles === undefined || raw.profiles === null ? null : stringList(raw.profiles, `${id}.profiles`)
  if (profiles && profiles.some((p) => !PROFILES.includes(p as Profile))) fail(id, 'perfil desconocido')
  const params: Record<string, RuleParam> = {}
  if (raw.params !== undefined) {
    if (!isObject(raw.params)) fail(id, '«params» debe ser un objeto')
    for (const [k, v] of Object.entries(raw.params as Record<string, unknown>)) params[k] = param(v, `${id}.params.${k}`)
  }
  return {
    id,
    family,
    severity,
    kind,
    weight,
    enabled: raw.enabled === undefined ? true : raw.enabled === true,
    profiles: profiles as Profile[] | null,
    params,
    why: bilingual(raw.why, `${id}.why`),
    howToRefute: bilingual(raw.howToRefute, `${id}.howToRefute`),
  }
}

export function dictionaryFromData(raw: unknown, where: string): Dictionary {
  if (!isObject(raw)) return fail(where, 'el diccionario no es un objeto')
  const lists = Object.fromEntries(LIST_KEYS.map((k) => [k, stringList(raw[k], `${where}.${k}`)])) as Record<(typeof LIST_KEYS)[number], string[]>
  const units: Record<string, UnitDefinition> = {}
  if (raw.units !== undefined) {
    if (!isObject(raw.units)) fail(where, '«units» debe ser un objeto')
    for (const [k, v] of Object.entries(raw.units as Record<string, unknown>)) {
      if (!isObject(v) || typeof v.dimension !== 'string' || typeof v.factor !== 'number') fail(`${where}.units.${k}`, 'necesita «dimension» y «factor»')
      const u = v as { dimension: string; factor: number }
      units[k] = { dimension: u.dimension, factor: u.factor }
    }
  }
  const sections: Partial<Record<SectionKey, string[]>> = {}
  if (raw.sections !== undefined) {
    if (!isObject(raw.sections)) fail(where, '«sections» debe ser un objeto')
    for (const [k, v] of Object.entries(raw.sections as Record<string, unknown>)) sections[k as SectionKey] = stringList(v, `${where}.sections.${k}`)
  }
  return { ...lists, units, sections }
}

export function ruleSetFromData(raw: RawRuleSet): RuleSet {
  if (typeof raw.version !== 'string') fail('reglas', 'falta «version»')
  const rules = raw.rules.map(ruleFromData)
  const ids = new Set<string>()
  for (const r of rules) {
    if (ids.has(r.id)) fail(r.id, 'regla repetida')
    ids.add(r.id)
  }
  rules.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  return {
    version: raw.version,
    rules,
    dictionaries: { es: dictionaryFromData(raw.dictionaries.es, 'es'), en: dictionaryFromData(raw.dictionaries.en, 'en') },
  }
}

export type RuleSetPatch = {
  version?: string
  rules?: readonly unknown[]
  dictionaries?: Partial<Record<Lang, unknown>>
  replaceDictionaries?: boolean
}

export function extendRuleSet(base: RuleSet, patch: RuleSetPatch): RuleSet {
  const byId = new Map(base.rules.map((r) => [r.id, r]))
  for (const raw of patch.rules ?? []) {
    if (!isObject(raw) || typeof raw.id !== 'string') fail('regla', 'falta «id»')
    const r = raw as Record<string, unknown> & { id: string }
    const prev = byId.get(r.id)
    const merged = prev
      ? ruleFromData({ ...prev, level: prev.severity, ...r, params: { ...prev.params, ...(isObject(r.params) ? r.params : {}) } })
      : ruleFromData(r)
    byId.set(merged.id, merged)
  }
  const dictionaries = { ...base.dictionaries }
  for (const lang of ['es', 'en'] as const) {
    const extra = patch.dictionaries?.[lang]
    if (extra === undefined) continue
    const d = dictionaryFromData(extra, lang)
    const prev = base.dictionaries[lang]
    if (patch.replaceDictionaries) {
      dictionaries[lang] = d
      continue
    }
    const lists = Object.fromEntries(LIST_KEYS.map((k) => [k, [...new Set([...prev[k], ...d[k]])]])) as Record<(typeof LIST_KEYS)[number], string[]>
    const sections: Partial<Record<SectionKey, readonly string[]>> = { ...prev.sections }
    for (const [k, v] of Object.entries(d.sections) as Array<[SectionKey, readonly string[]]>) sections[k] = [...new Set([...(prev.sections[k] ?? []), ...v])]
    dictionaries[lang] = { ...lists, units: { ...prev.units, ...d.units }, sections }
  }
  const rules = [...byId.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  return { version: patch.version ?? base.version, rules, dictionaries }
}
