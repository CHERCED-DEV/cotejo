#!/usr/bin/env node
import { existsSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { createServer } from './server.js'

const argv = process.argv.slice(2)
const at = argv.findIndex((a) => a === '--raiz' || a === '--root')
const fromArg = at !== -1 ? argv[at + 1] : argv.find((a) => a.startsWith('--raiz=') || a.startsWith('--root='))?.split('=')[1]
const root = resolve(fromArg ?? process.env.COTEJO_RAIZ ?? process.cwd())

if (!existsSync(root) || !statSync(root).isDirectory()) {
  process.stderr.write(`cotejo-mcp: no existe la carpeta raíz ${root}\n`)
  process.exit(2)
}

await createServer(root).connect(new StdioServerTransport())
process.stderr.write(`cotejo-mcp: listo, solo lectura sobre ${root}\n`)
