import type { DocModel } from './ingest.js'
import type { Profile, SectionKey } from './types.js'

export const PROFILES: readonly Profile[] = ['speckit', 'cherced', 'breve']

export function sectionKeys(doc: DocModel): Set<SectionKey> {
  const keys = new Set<SectionKey>()
  for (const s of doc.sections) if (s.key) keys.add(s.key)
  return keys
}

export function detectProfile(doc: DocModel): Profile | null {
  const keys = sectionKeys(doc)
  const labels = [...doc.idDefs.keys()]
  const briefLabels = labels.filter((l) => /^[RCQ]-\d{1,2}$/.test(l)).length
  if (keys.has('outOfScope') && (keys.has('inScope') || keys.has('problem')) && briefLabels > 0) return 'breve'
  if (keys.has('userScenarios') || (keys.has('functionalRequirements') && keys.has('successCriteria') && !keys.has('whatItDoes'))) return 'speckit'
  const title = doc.sections.find((s) => s.depth === 1)?.title ?? ''
  if ((keys.has('whatItDoes') && keys.has('requirements')) || /^\d{3}\s*[—–-]\s/u.test(title)) return 'cherced'
  return null
}

export function satisfied(keys: ReadonlySet<SectionKey>, requirement: string): boolean {
  return requirement.split('|').some((k) => keys.has(k.trim() as SectionKey))
}
