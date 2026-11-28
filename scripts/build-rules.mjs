import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import YAML from 'yaml'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

export function loadRawRules(dir = join(root, 'rules')) {
  const manifest = YAML.parse(readFileSync(join(dir, 'cotejo.yml'), 'utf8'))
  const rules = []
  for (const style of manifest.styles) {
    const styleDir = join(dir, style)
    for (const f of readdirSync(styleDir).filter((x) => x.endsWith('.yml')).sort()) rules.push(YAML.parse(readFileSync(join(styleDir, f), 'utf8')))
  }
  const dictionaries = {}
  for (const rel of manifest.dictionaries) {
    const d = YAML.parse(readFileSync(join(dir, rel), 'utf8'))
    const { lang, ...rest } = d
    dictionaries[lang] = rest
  }
  return { version: String(manifest.version), rules, dictionaries }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const raw = loadRawRules()
  const body = JSON.stringify(raw, null, 2)
  const out = `import { ruleSetFromData, type RawRuleSet } from './rules-data.js'\nimport type { RuleSet } from './types.js'\n\nconst RAW: RawRuleSet = ${body}\n\nexport const DEFAULT_RULES: RuleSet = ruleSetFromData(RAW)\n`
  writeFileSync(join(root, 'packages', 'core', 'src', 'default-rules.ts'), out)
  const lexicon = YAML.parse(readFileSync(join(root, 'rules', 'lexicon', 'es-en.yml'), 'utf8'))
  const lex = `import type { Lexicon } from './types.js'

export const DEFAULT_LEXICON: Lexicon = ${JSON.stringify({ version: String(lexicon.version), terms: lexicon.terms }, null, 2)}
`
  writeFileSync(join(root, 'packages', 'trace', 'src', 'default-lexicon.ts'), lex)
  console.log(`default-rules.ts: ${raw.rules.length} reglas, diccionarios ${Object.keys(raw.dictionaries).join(', ')}; default-lexicon.ts: ${Object.keys(lexicon.terms).length} términos`)
}
