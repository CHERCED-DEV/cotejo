export type ParsedArgs = { command: string | null; positional: string[]; flags: Map<string, string | true> }

const ALIASES: Record<string, string> = {
  output: 'salida',
  profile: 'perfil',
  lang: 'idioma',
  rules: 'reglas',
  baseline: 'linea-base',
  root: 'raiz',
  out: 'archivo',
  file: 'archivo',
  'fail-on': 'falla-con',
  semantic: 'semantica',
  models: 'modelos',
  index: 'indice',
  by: 'quien',
  note: 'motivo',
  include: 'incluir',
  exclude: 'excluir',
  magnets: 'imanes',
  h: 'ayuda',
  help: 'ayuda',
  v: 'version',
}

const BOOLEAN = new Set(['semantica', 'ayuda', 'version', 'sin-traza'])

export const COMMANDS: Record<string, string> = {
  analizar: 'analizar',
  analyze: 'analizar',
  indexar: 'indexar',
  index: 'indexar',
  'linea-base': 'linea-base',
  baseline: 'linea-base',
  ayuda: 'ayuda',
  help: 'ayuda',
}

export function parseArgs(argv: readonly string[]): ParsedArgs {
  const positional: string[] = []
  const flags = new Map<string, string | true>()
  let command: string | null = null
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] as string
    if (a === '--') {
      positional.push(...argv.slice(i + 1))
      break
    }
    if (a.startsWith('-') && a.length > 1) {
      const body = a.replace(/^--?/, '')
      const eq = body.indexOf('=')
      const rawName = eq === -1 ? body : body.slice(0, eq)
      const name = ALIASES[rawName] ?? rawName
      if (eq !== -1) flags.set(name, body.slice(eq + 1))
      else if (BOOLEAN.has(name)) flags.set(name, true)
      else {
        const next = argv[i + 1]
        if (next === undefined || next.startsWith('--')) flags.set(name, true)
        else {
          flags.set(name, next)
          i++
        }
      }
      continue
    }
    if (command === null && COMMANDS[a]) command = COMMANDS[a] as string
    else positional.push(a)
  }
  return { command, positional, flags }
}

export function flag(args: ParsedArgs, name: string): string | undefined {
  const v = args.flags.get(name)
  return typeof v === 'string' ? v : undefined
}
