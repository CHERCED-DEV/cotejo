import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { DEFAULT_RULES, extendRuleSet, type RuleSet } from 'cotejo-core'
import YAML from 'yaml'

function readYaml(path: string): unknown {
  return YAML.parse(readFileSync(path, 'utf8'), { maxAliasCount: 50 })
}

function yamlFiles(dir: string): string[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'))
    .sort()
    .map((f) => join(dir, f))
}

export function loadRules(dir: string): RuleSet {
  const rules: unknown[] = []
  const dictionaries: Partial<Record<'es' | 'en', unknown>> = {}
  let version: string | undefined
  let replaceDictionaries = false
  const take = (doc: unknown) => {
    if (typeof doc !== 'object' || doc === null) return
    const d = doc as Record<string, unknown>
    if (typeof d.id === 'string') rules.push(d)
    else if (d.lang === 'es' || d.lang === 'en') {
      const { lang, ...rest } = d
      dictionaries[lang as 'es' | 'en'] = rest
    }
  }
  const manifestPath = join(dir, 'cotejo.yml')
  if (existsSync(manifestPath)) {
    const manifest = readYaml(manifestPath) as { version?: unknown; styles?: unknown; dictionaries?: unknown; replaceDictionaries?: unknown }
    if (typeof manifest.version === 'string') version = manifest.version
    replaceDictionaries = manifest.replaceDictionaries === true
    for (const style of Array.isArray(manifest.styles) ? manifest.styles : []) {
      const styleDir = join(dir, String(style))
      if (existsSync(styleDir) && statSync(styleDir).isDirectory()) for (const f of yamlFiles(styleDir)) take(readYaml(f))
    }
    for (const rel of Array.isArray(manifest.dictionaries) ? manifest.dictionaries : []) take(readYaml(join(dir, String(rel))))
  } else {
    for (const f of yamlFiles(dir)) take(readYaml(f))
  }
  return extendRuleSet(DEFAULT_RULES, { ...(version ? { version } : {}), rules, dictionaries, replaceDictionaries })
}
