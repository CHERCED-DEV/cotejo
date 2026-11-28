import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { analyzeFile, DEFAULT_BASELINE, fingerprints, OutsideRootError, readBaseline, combineSarif } from 'cotejo'
import { compactSummary, CORE_VERSION, toMarkdown, type Lang, type Profile } from 'cotejo-core'
import { z } from 'zod'

const PERFIL = z.enum(['speckit', 'cherced', 'breve']).optional().describe('Perfil de la spec. Vacío para reconocerlo solo.')
const IDIOMA = z.enum(['es', 'en']).optional().describe('Idioma de los mensajes. Vacío para detectarlo.')
const RUTA = z.string().min(1).describe('Ruta de la spec, relativa a la carpeta raíz del servidor.')

type Args = { ruta: string; perfil?: Profile | undefined; idioma?: Lang | undefined }

function text(t: string, isError = false) {
  return { content: [{ type: 'text' as const, text: t }], ...(isError ? { isError: true } : {}) }
}

export function createServer(rootDir: string): McpServer {
  const root = resolve(rootDir)
  const server = new McpServer({ name: 'cotejo', version: CORE_VERSION })

  const run = (args: Args) => {
    const baselinePath = join(root, DEFAULT_BASELINE)
    const baseline = existsSync(baselinePath) ? fingerprints(readBaseline(baselinePath)) : []
    return analyzeFile(args.ruta, { root, ...(args.perfil ? { profile: args.perfil } : {}), ...(args.idioma ? { lang: args.idioma } : {}), baseline })
  }
  const guard = <T extends Args>(fn: (args: T) => string) => async (args: T) => {
    try {
      return text(fn(args))
    } catch (e) {
      if (e instanceof OutsideRootError) return text(`cotejo: la ruta «${args.ruta}» está fuera de la carpeta raíz; se rechaza.`, true)
      return text(`cotejo: ${(e as Error).message}`, true)
    }
  }

  server.registerTool(
    'cotejo_analizar',
    {
      title: 'Cotejo: analizar una spec',
      description: 'Revisa una spec con la capa determinista de Cotejo, sin red ni modelos, y devuelve el reporte completo (JSON, Markdown o SARIF). Solo lee dentro de la carpeta raíz.',
      inputSchema: { ruta: RUTA, perfil: PERFIL, idioma: IDIOMA, salida: z.enum(['json', 'markdown', 'sarif']).optional().describe('Formato del reporte. Por defecto, json.') },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    guard((args: Args & { salida?: 'json' | 'markdown' | 'sarif' | undefined }) => {
      const { report } = run(args)
      if (args.salida === 'markdown') return toMarkdown(report, args.idioma ?? report.lang)
      if (args.salida === 'sarif') return JSON.stringify(combineSarif([report]))
      return JSON.stringify(report)
    }),
  )

  server.registerTool(
    'cotejo_resumen',
    {
      title: 'Cotejo: resumen compacto para agentes',
      description: 'Devuelve el resumen compacto de los hallazgos de una spec: un hallazgo por línea con la cita mínima. Gasta una fracción de los tokens de la spec completa. Solo lee dentro de la carpeta raíz.',
      inputSchema: { ruta: RUTA, perfil: PERFIL, idioma: IDIOMA },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    guard((args: Args) => {
      const { report } = run(args)
      return compactSummary(report, args.idioma ?? report.lang)
    }),
  )

  return server
}
