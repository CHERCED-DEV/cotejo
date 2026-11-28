---
name: cotejo
description: Revisa una spec (spec.md, requisitos, criterios) con Cotejo, un revisor local y determinista, y trabaja sobre su resumen compacto en lugar de leer la spec completa. Úsala antes de estimar o implementar una spec larga, cuando pidan revisar contradicciones, duplicados, términos vagos, referencias rotas o requisitos que el repo quizá ya tiene, o para preparar un PR que toca specs.
---

# Cotejo: la spec contra sí misma, sin gastar tokens en leerla entera

Cotejo corre en local, sin red y sin modelos remotos. Encuentra contradicciones de valor y de polaridad, duplicados,
términos vagos, acrónimos sin definir, referencias rotas y, con `--repo`, requisitos que posiblemente ya están
implementados. Cada hallazgo trae su línea, su ID y cómo refutarlo.

## Cómo se usa

1. Corre la CLI sobre la spec y pide el resumen compacto. No abras la spec completa todavía.

   ```bash
   npx cotejo analizar ruta/a/spec.md --salida resumen --falla-con nunca
   ```

   Si el paquete todavía no está publicado, usa el repo local de Cotejo:
   `node <carpeta-de-cotejo>/packages/cli/dist/bin.js analizar ruta/a/spec.md --salida resumen --falla-con nunca`.

2. Lee el resumen. Tiene una línea por hallazgo de severidad `E` (error) o `W` (advertencia), con el ID del hallazgo,
   la regla, las líneas y la cita mínima. Las notas `N` vienen agrupadas por regla al final.

3. Abre solo las líneas que el resumen cita, con un rango corto alrededor. Esa es la evidencia; no hace falta más.

4. Para decidir sobre un hallazgo, pide su detalle en Markdown (por qué es un problema y cómo refutarlo):

   ```bash
   npx cotejo analizar ruta/a/spec.md --salida markdown --falla-con nunca
   ```

5. Si la spec vive junto al código, agrega `--repo .` para ver qué requisitos posiblemente ya existen. El resultado
   es una lista de archivos para revisar, nunca una afirmación de que algo ya existe.

## Reglas para el agente

- Cita los hallazgos por su ID (`CT-0007`) y su línea. No inventes hallazgos que el reporte no trae.
- Cotejo no decide si un requisito es correcto o necesario: eso es de la persona. Propón el cambio y explica la
  evidencia; no reescribas la spec sin que te lo pidan.
- Si un hallazgo es un falso positivo aceptado por el equipo, agrégalo a la línea base en vez de discutirlo cada vez:

  ```bash
  npx cotejo linea-base descartar ruta/a/spec.md CT-0007 --motivo "aplica a otro canal"
  ```

- Las capas semánticas (`--semantica`) son opcionales, necesitan modelos descargados de antemano y devuelven una lista
  ordenada para revisar, no veredictos.
- Para clientes MCP existe el servidor `cotejo-mcp` (herramientas `cotejo_analizar` y `cotejo_resumen`), de solo
  lectura sobre una carpeta raíz.
