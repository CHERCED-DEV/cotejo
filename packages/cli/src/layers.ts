import type { CotejoReport } from 'cotejo-core'
import type { ParsedArgs } from './args.js'
import type { FileAnalysis } from './analyze-file.js'
import { UsageError } from './errors.js'
import type { Io } from './main.js'

export async function extraLayers(a: FileAnalysis, args: ParsedArgs, _io: Io, _root: string, _baseline: readonly string[]): Promise<CotejoReport> {
  if (args.flags.has('repo') || args.flags.has('indice')) throw new UsageError('la capa C4 (--repo) todavía no está disponible en esta versión')
  if (args.flags.has('semantica')) throw new UsageError('las capas C2 y C3 (--semantica) todavía no están disponibles en esta versión')
  return a.report
}

export async function indexCommand(_args: ParsedArgs, _io: Io, _root: string): Promise<number> {
  throw new UsageError('cotejo indexar todavía no está disponible en esta versión')
}
