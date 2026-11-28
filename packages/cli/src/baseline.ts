import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import type { Finding } from 'cotejo-core'

export type BaselineStatus = 'aceptado' | 'descartado'

export type BaselineEntry = {
  fingerprint: string
  status: BaselineStatus
  rule: string
  file: string
  unitId: string | null
  by: string
  at: string
  note: string | null
}

export type BaselineFile = { schemaVersion: 1; entries: BaselineEntry[] }

export const DEFAULT_BASELINE = '.cotejo-baseline.json'

export function readBaseline(path: string): BaselineFile {
  if (!existsSync(path)) return { schemaVersion: 1, entries: [] }
  const raw = JSON.parse(readFileSync(path, 'utf8')) as Partial<BaselineFile>
  if (raw.schemaVersion !== 1 || !Array.isArray(raw.entries)) throw new Error(`línea base no válida: ${path}`)
  return { schemaVersion: 1, entries: raw.entries }
}

export function writeBaseline(path: string, file: BaselineFile): void {
  const entries = [...new Map(file.entries.map((e) => [e.fingerprint, e])).values()].sort((a, b) => (a.fingerprint < b.fingerprint ? -1 : 1))
  writeFileSync(path, `${JSON.stringify({ schemaVersion: 1, entries }, null, 2)}\n`)
}

export function fingerprints(file: BaselineFile): string[] {
  return file.entries.map((e) => e.fingerprint)
}

export function entriesFor(findings: readonly Finding[], status: BaselineStatus, by: string, at: string, note: string | null): BaselineEntry[] {
  return findings.map((f) => ({
    fingerprint: f.fingerprint,
    status,
    rule: f.rule,
    file: f.evidence[0]?.file ?? '',
    unitId: f.evidence[0]?.unitId ?? null,
    by,
    at,
    note,
  }))
}
