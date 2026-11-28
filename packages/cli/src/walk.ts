import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { toPosix } from './paths.js'

export type IgnoreRule = { base: string; regex: RegExp; negate: boolean; dirOnly: boolean }

const ALWAYS_SKIP = new Set(['.git', 'node_modules', '.hg', '.svn'])
export const DEFAULT_EXTENSIONS = ['ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs', 'json', 'md', 'mdx', 'scss', 'css', 'yml', 'yaml', 'py', 'go', 'rs', 'java', 'kt', 'swift', 'cs', 'vue', 'svelte']

function globBody(pattern: string): string {
  let re = ''
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i] as string
    if (ch === '*') {
      if (pattern[i + 1] === '*') {
        if (pattern[i + 2] === '/') {
          re += '(?:.*/)?'
          i += 2
        } else {
          re += '.*'
          i += 1
        }
      } else re += '[^/]*'
    } else if (ch === '?') re += '[^/]'
    else if (ch === '[') {
      const end = pattern.indexOf(']', i + 1)
      if (end === -1) re += '\\['
      else {
        re += `[${pattern.slice(i + 1, end).replace(/\\/g, '\\\\')}]`
        i = end
      }
    } else if (ch === '\\' && i + 1 < pattern.length) {
      re += (pattern[i + 1] as string).replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
      i++
    } else re += ch.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
  }
  return re
}

export function parseIgnore(content: string, base: string): IgnoreRule[] {
  const rules: IgnoreRule[] = []
  for (const raw of content.split(/\r?\n/)) {
    let line = raw.replace(/(?<!\\)\s+$/, '')
    if (!line || line.startsWith('#')) continue
    let negate = false
    if (line.startsWith('!')) {
      negate = true
      line = line.slice(1)
    }
    if (line.startsWith('\\#') || line.startsWith('\\!')) line = line.slice(1)
    let dirOnly = false
    if (line.endsWith('/')) {
      dirOnly = true
      line = line.slice(0, -1)
    }
    if (line.startsWith('./')) line = line.slice(2)
    const anchored = line.startsWith('/') || line.includes('/')
    if (line.startsWith('/')) line = line.slice(1)
    if (!line) continue
    const body = globBody(line)
    const regex = new RegExp(anchored ? `^${body}(?:/.*)?$` : `(?:^|/)${body}(?:/.*)?$`)
    rules.push({ base, regex, negate, dirOnly })
  }
  return rules
}

export function isIgnored(rel: string, isDir: boolean, rules: readonly IgnoreRule[]): boolean {
  let ignored = false
  for (const r of rules) {
    if (r.base && !(rel === r.base || rel.startsWith(`${r.base}/`))) continue
    const local = r.base ? rel.slice(r.base.length + 1) : rel
    if (!local) continue
    if (!r.regex.test(local)) continue
    if (r.dirOnly && !isDir && !local.includes('/')) continue
    ignored = !r.negate
  }
  return ignored
}

export type WalkOptions = { include?: readonly string[]; exclude?: readonly string[]; extensions?: readonly string[]; maxBytes?: number }

export function walkRepo(root: string, options: WalkOptions = {}): Array<{ path: string; text: string }> {
  const extensions = new Set((options.extensions ?? DEFAULT_EXTENSIONS).map((e) => e.toLowerCase()))
  const maxBytes = options.maxBytes ?? 512 * 1024
  const extra = (options.exclude ?? []).flatMap((p) => parseIgnore(p, ''))
  const out: Array<{ path: string; text: string }> = []
  const visit = (dirRel: string, inherited: readonly IgnoreRule[]) => {
    const dirAbs = join(root, dirRel)
    const ignoreFile = join(dirAbs, '.gitignore')
    const rules = existsSync(ignoreFile) ? [...inherited, ...parseIgnore(readFileSync(ignoreFile, 'utf8'), dirRel)] : inherited
    const entries = readdirSync(dirAbs, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    for (const e of entries) {
      const rel = dirRel ? `${dirRel}/${e.name}` : e.name
      const st = lstatSync(join(dirAbs, e.name))
      if (st.isSymbolicLink()) continue
      if (st.isDirectory()) {
        if (ALWAYS_SKIP.has(e.name)) continue
        if (isIgnored(rel, true, rules) || isIgnored(rel, true, extra)) continue
        visit(rel, rules)
        continue
      }
      if (!st.isFile()) continue
      const ext = e.name.includes('.') ? (e.name.split('.').pop() as string).toLowerCase() : ''
      if (!extensions.has(ext) || st.size > maxBytes) continue
      if (isIgnored(rel, false, rules) || isIgnored(rel, false, extra)) continue
      out.push({ path: toPosix(rel), text: readFileSync(join(dirAbs, e.name), 'utf8') })
    }
  }
  const includes = options.include && options.include.length > 0 ? options.include : ['']
  const rootRules = existsSync(join(root, '.gitignore')) ? parseIgnore(readFileSync(join(root, '.gitignore'), 'utf8'), '') : []
  for (const inc of includes) {
    const rel = toPosix(inc).replace(/^\.\/?/, '').replace(/\/$/, '')
    if (!rel) {
      visit('', [])
      continue
    }
    if (!existsSync(join(root, rel)) || isIgnored(rel, true, rootRules) || isIgnored(rel, true, extra)) continue
    let inherited = rootRules
    const parts = rel.split('/')
    for (let i = 1; i < parts.length; i++) {
      const sub = parts.slice(0, i).join('/')
      const f = join(root, sub, '.gitignore')
      if (existsSync(f)) inherited = [...inherited, ...parseIgnore(readFileSync(f, 'utf8'), sub)]
    }
    visit(rel, inherited)
  }
  return out
}
