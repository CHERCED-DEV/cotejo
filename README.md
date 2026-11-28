# Cotejo

[English](./README.en.md)

Revisor de specs local y determinista. Confronta una spec consigo misma y con el código, sin gastar tokens de LLM, y
encuentra cinco fallas:

- contradicciones;
- duplicados;
- ambigüedad;
- referencias rotas;
- requisitos que el producto probablemente ya tiene.

Cada hallazgo trae su evidencia (archivo, línea, id y fragmento original), su puntaje desglosado, por qué es un
problema y cómo refutarlo.

Estado: en construcción. El repo todavía es local y no tiene releases públicos.

## El núcleo: `cotejo-core`

Puro, síncrono y determinista: sin red, sin sistema de archivos, sin modelos y sin dependencias. Corre igual en Node 20+
y en un Web Worker. Entra texto y sale un reporte.

```ts
import { analyze, reportHash, toSarif, toMarkdown, compactSummary } from 'cotejo-core'

const report = analyze({ text, path: 'spec.md', profile: 'breve' })
report.findings
reportHash(report)
toSarif(report, { max: 1000 })
toMarkdown(report, 'es')
compactSummary(report, 'es')
```

- **Perfiles:** `speckit`, `cherced` y `breve`. Sin perfil, Cotejo intenta reconocerlo; si no reconoce la plantilla,
  `profile` queda en `null` y no aplica las reglas de estructura.
- **Reproducible:** la misma entrada y las mismas reglas dan el mismo `reportHash`, que excluye `timingsMs`.
- **Línea base:** `analyze(input, { baseline: [huellas] })` oculta los hallazgos ya aceptados o descartados.
- **Reglas como datos:** viven en `rules/` en YAML con el estilo de Vale y llegan al núcleo ya cargadas
  (`DEFAULT_RULES`).

## Origen y crédito

Cotejo convierte en producto la investigación y la medición de la propuesta 014 del portafolio
[CHERCED-WORLD](https://github.com/CHERCED-DEV/CHERCED-WORLD), de Camilo Hernandez (12 de noviembre de 2026):

- [propuesta](https://github.com/CHERCED-DEV/CHERCED-WORLD/blob/main/specs/014-gestor-de-specs/propuesta.md);
- [investigación](https://github.com/CHERCED-DEV/CHERCED-WORLD/blob/main/specs/014-gestor-de-specs/investigacion.md);
- [medición](https://github.com/CHERCED-DEV/CHERCED-WORLD/tree/main/specs/014-gestor-de-specs/medicion).

El generador del corpus sintético y el script de medición vienen de esa medición.

## Licencia

[MIT](./LICENSE).
