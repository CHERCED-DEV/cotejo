import type { Family, Lang, Severity } from './types.js'

export const SEVERITY_LABEL: Record<Lang, Record<Severity, string>> = {
  es: { error: 'error', warning: 'advertencia', note: 'nota' },
  en: { error: 'error', warning: 'warning', note: 'note' },
}

export const FAMILY_LABEL: Record<Lang, Record<Family, string>> = {
  es: {
    structure: 'Estructura',
    ids: 'IDs',
    references: 'Referencias',
    glossary: 'Glosario',
    numbers: 'Números y unidades',
    language: 'Lenguaje',
    duplicates: 'Duplicados',
    'value-conflict': 'Contradicción de valor',
    'polarity-conflict': 'Polaridad opuesta',
    coverage: 'Cobertura',
  },
  en: {
    structure: 'Structure',
    ids: 'IDs',
    references: 'References',
    glossary: 'Glossary',
    numbers: 'Numbers and units',
    language: 'Language',
    duplicates: 'Duplicates',
    'value-conflict': 'Value conflict',
    'polarity-conflict': 'Opposite polarity',
    coverage: 'Coverage',
  },
}

export const TEXT: Record<Lang, Record<string, string>> = {
  es: {
    title: 'Cotejo: reporte de {file}',
    titleNoFile: 'Cotejo: reporte',
    tool: 'Herramienta',
    schema: 'esquema',
    profile: 'Perfil',
    noProfile: 'sin plantilla reconocida: no se aplicaron las reglas de estructura',
    lang: 'Idioma',
    units: 'Unidades',
    input: 'Huella de la entrada',
    config: 'configuración',
    models: 'Modelos',
    noModels: 'ninguno',
    timings: 'Tiempos',
    summary: 'Resumen',
    severity: 'Severidad',
    findings: 'Hallazgos',
    family: 'Familia',
    noFindings: 'Sin hallazgos.',
    why: 'Por qué',
    score: 'Puntaje',
    evidence: 'Evidencia',
    refute: 'Cómo refutarlo',
    fingerprint: 'Huella',
    more: 'y {n} más',
    compactHeader: 'cotejo {version} · {file} · perfil {profile} · {lang} · {units} unidades · E {e} · W {w} · N {n}',
    compactNoProfile: 'sin plantilla',
    compactNotes: 'notas agrupadas por regla',
  },
  en: {
    title: 'Cotejo: report for {file}',
    titleNoFile: 'Cotejo: report',
    tool: 'Tool',
    schema: 'schema',
    profile: 'Profile',
    noProfile: 'no recognized template: structure rules were not applied',
    lang: 'Language',
    units: 'Units',
    input: 'Input fingerprint',
    config: 'configuration',
    models: 'Models',
    noModels: 'none',
    timings: 'Timings',
    summary: 'Summary',
    severity: 'Severity',
    findings: 'Findings',
    family: 'Family',
    noFindings: 'No findings.',
    why: 'Why',
    score: 'Score',
    evidence: 'Evidence',
    refute: 'How to refute it',
    fingerprint: 'Fingerprint',
    more: 'and {n} more',
    compactHeader: 'cotejo {version} · {file} · profile {profile} · {lang} · {units} units · E {e} · W {w} · N {n}',
    compactNoProfile: 'no template',
    compactNotes: 'notes grouped by rule',
  },
}

export function t(lang: Lang, key: string, vars: Record<string, string | number> = {}): string {
  const template = TEXT[lang][key] ?? key
  return template.replace(/\{(\w+)\}/g, (w, k: string) => (vars[k] === undefined ? w : String(vars[k])))
}
