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

## Origen y crédito

Cotejo convierte en producto la investigación y la medición de la propuesta 014 del portafolio
[CHERCED-WORLD](https://github.com/CHERCED-DEV/CHERCED-WORLD), de Camilo Hernandez (12 de noviembre de 2026):

- [propuesta](https://github.com/CHERCED-DEV/CHERCED-WORLD/blob/main/specs/014-gestor-de-specs/propuesta.md);
- [investigación](https://github.com/CHERCED-DEV/CHERCED-WORLD/blob/main/specs/014-gestor-de-specs/investigacion.md);
- [medición](https://github.com/CHERCED-DEV/CHERCED-WORLD/tree/main/specs/014-gestor-de-specs/medicion).

El generador del corpus sintético y el script de medición vienen de esa medición.

## Licencia

[MIT](./LICENSE).
