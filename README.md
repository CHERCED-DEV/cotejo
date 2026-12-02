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

**Estado:** versión 0.3.0. Cada release trae los tarballs de `cotejo-core`, `cotejo-semantic` y `cotejo-trace`, que se
instalan por URL. No hay paquete en npm, así que la CLI, la Action y el servidor MCP corren desde este repo.

## Qué revisa

La capa determinista (C1) corre sin red, sin modelos y en menos de un segundo para 10.000 líneas. Las capas C2 a C4 son
opcionales.

| Capa | Familia | Qué revisa |
|---|---|---|
| C1 | Estructura | Secciones obligatorias por perfil (`speckit`, `cherced`, `breve`), secciones vacías, `[NEEDS CLARIFICATION]`, `TBD` y `TODO` |
| C1 | IDs | IDs repetidos, ancho inconsistente, requisitos sin criterio y criterios sin requisito |
| C1 | Referencias | IDs citados que no existen, anclas rotas y, en la CLI, enlaces a archivos que no existen |
| C1 | Glosario | Acrónimos sin definir, términos y acrónimos definidos y no usados, variantes del mismo término |
| C1 | Números | Números sin unidad junto a magnitudes con dimensión, el mismo valor con unidades distintas |
| C1 | Lenguaje | Vagos, subjetivos, escapatorias, superlativos, listas abiertas, «y/o» y cantidades sin número, en español y en inglés |
| C1 | Duplicados | Exactos por texto normalizado y casi exactos por *shingles* de 5 caracteres con Jaccard de 0,9 o más |
| C1 | Contradicción de valor | La misma frase con los números enmascarados (y las unidades normalizadas) y otro valor |
| C1 | Polaridad opuesta | Las mismas palabras de contenido, una con negación y otra sin |
| C1 | Cobertura (`breve`) | Criterios que no cubren ningún requisito o cubren uno que no existe, y requisitos sin criterio |
| C1 | Oficio (en Estructura) | Detalle de implementación dentro de la spec, «No incluye» que falta, está vacío o solo trae relleno, y criterios que juntan dos comprobaciones |
| C2 + C3 | Semántica | Embeddings que proponen candidatos y un NLI pequeño que los ordena. Lista para revisar, nunca un veredicto |
| C4 | Trazabilidad | «Posiblemente implementado»: BM25 sobre el repo con un puente de glosario es→en. Nunca dice «ya existe» |

## Cómo se usa

Mientras no haya paquete en npm, la CLI corre desde este repo:

```bash
npm ci
npm run build
node packages/cli/dist/bin.js analizar specs/mi-spec.md --salida resumen
```

Con el paquete publicado sería `npx cotejo analizar …`. Los comandos:

```bash
cotejo analizar <spec.md...> [--salida json|sarif|markdown|resumen] [--perfil speckit|cherced|breve] [--idioma es|en]
                [--repo <carpeta>] [--indice <indice.json>] [--reglas <carpeta>] [--linea-base <archivo>]
                [--raiz <carpeta>] [--archivo <salida>] [--max 1000] [--falla-con error|warning|note|nunca]
cotejo indexar --repo <carpeta> --archivo <indice.json> [--incluir app,lib] [--excluir "**/privado/**"]
cotejo linea-base crear <spec.md> | aceptar <spec.md> <huella|CT-n> | descartar <spec.md> <huella|CT-n> | listar
```

- **Alias en inglés:** `analyze`, `index`, `baseline`, `--output`, `--profile`, `--lang`, `--rules`, `--baseline`,
  `--root`, `--out` y `--fail-on`.
- **Salidas:** el JSON es la fuente de verdad, con esquema versionado. SARIF 2.1.0 lleva los 1.000 resultados más
  severos y dice cuántos quedaron fuera. El resumen compacto es para agentes: un hallazgo por línea con la cita mínima.
- **Código de salida:** 1 si hay hallazgos de la severidad de `--falla-con` (por defecto, `error`), 2 si la llamada
  está mal o pide algo fuera de la raíz, 0 en otro caso.
- **Línea base:** `.cotejo-baseline.json` en el repo analizado guarda las huellas aceptadas o descartadas, con quién,
  cuándo y por qué. Las corridas siguientes muestran solo lo nuevo.
- **Seguridad:** la CLI, la Action y el servidor MCP solo leen, rechazan rutas fuera de la carpeta raíz (también por
  enlaces simbólicos), no ejecutan nada del repo analizado (el índice recorre el disco y respeta `.gitignore`, sin
  llamar a git) y no usan la red.

### GitHub Action

```yaml
permissions:
  contents: read
  security-events: write

jobs:
  cotejo:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: CHERCED-DEV/cotejo/action@main
        with:
          specs: 'specs/**/spec.md'
          falla-con: nunca
```

Revisa solo las specs que cambian en el PR, sube el SARIF a code scanning y GitHub anota las líneas. En un fork sin
permiso de code scanning deja el SARIF y el Markdown como artefacto y el resumen en el log. Conviene fijar una
etiqueta (`@v0.3.0`) o un SHA en lugar de `main`.

### Agentes: skill de Claude Code y servidor MCP

- [`skill/SKILL.md`](./skill/SKILL.md) corre la CLI, lee el resumen compacto y abre solo las líneas citadas.
- `cotejo-mcp` es un servidor MCP local por stdio con dos herramientas de solo lectura, `cotejo_analizar` y
  `cotejo_resumen`, sobre una carpeta raíz declarada:

```json
{ "mcpServers": { "cotejo": { "command": "node", "args": ["<cotejo>/packages/mcp/dist/bin.js", "--raiz", "<repo>"] } } }
```

## El núcleo: `cotejo-core`

Puro, síncrono y determinista: sin red, sin sistema de archivos, sin modelos y sin dependencias. Corre igual en Node 20+
y en un Web Worker (`npm run check:worker` lo carga en un contexto sin APIs de Node ni del DOM). Entra texto y sale un
reporte.

```ts
import { analyze, reportHash, toSarif, toMarkdown, compactSummary } from 'cotejo-core'

const report = analyze({ text, path: 'spec.md', profile: 'breve' })
report.findings
reportHash(report)
toSarif(report, { max: 1000 })
toMarkdown(report, 'es')
compactSummary(report, 'es')
```

- **Contrato:** el de la sección «Núcleo» del plan de la 047, con un cambio desde la 0.2.0: cada modelo de
  `reproducibility.models` trae `id`, `sha256` y `revision`, y los dos últimos pueden ser `null` (ver «Capas C2 y
  C3»). Además exporta lo que usan las capas y la CLI (`ingest`, `makeFinding`, `mergeFindings`, `fileLinkFindings`,
  `extendRuleSet`). La 0.3.0 solo suma: listas nuevas en los diccionarios, `tables` y `codeBlocks` en el modelo del
  documento, `source` en cada unidad y `langVars` en `makeFinding`, para mensajes con variables propias de cada idioma.
- **Reproducible:** la misma entrada y las mismas reglas dan el mismo `reportHash`, que excluye `timingsMs`. Los
  puntajes se redondean a tres decimales.
- **Perfiles:** `speckit`, `cherced` y `breve`. Sin perfil, Cotejo intenta reconocerlo; si no reconoce la plantilla,
  `profile` queda en `null` y no aplica las reglas de estructura.
- **Puntaje:** 1,0 si el hallazgo es un hecho (un ID no existe) y un peso fijo si es un indicio (un término vago vale
  0,7; una contradicción de valor, 0,95). Los pesos viven en las reglas.
- **Instalación sin npm:** cada release trae `cotejo-core-<versión>.tgz` y su `SHA256SUMS`. Se instala por URL, con su
  hash en el lock: `npm install https://github.com/CHERCED-DEV/cotejo/releases/download/v0.3.0/cotejo-core-0.3.0.tgz`.
  En local sale de `npm run pack:release`, en `dist-release/`.

### Perfil `breve`

Es el formato de las specs cortas generadas (la 046):

```markdown
# Título

## Problema
## Incluye
## No incluye

## Requisitos
- **R-1**: …

## Criterios
- **C-1** (cubre R-1): Dado …, cuando …, entonces …

## Preguntas
- **Q-1**: ¿…? Por defecto: …
```

## Reglas como datos

Las reglas y los diccionarios viven en [`rules/`](./rules) en YAML, con el estilo de las reglas de Vale: una regla por
archivo en `rules/cotejo/`, con su familia, su nivel, su peso y sus mensajes en español y en inglés, y los diccionarios
en `rules/dictionaries/{es,en}.yml`. El núcleo los recibe ya cargados (`DEFAULT_RULES`). Un equipo agrega los suyos sin
tocar código:

```bash
cotejo analizar spec.md --reglas mis-reglas/
```

`mis-reglas/` puede cambiar el nivel de una regla (`id: language.vague` con `level: error`) o sumar términos
(`lang: es` con `vague: [pronto]`). Después de editar `rules/`, `npm run rules` regenera `default-rules.ts`.

### Reglas de oficio

Desde la 0.3.0, tres reglas revisan cómo está escrita la spec y no lo que pide. Las tres van en la familia «Estructura»:

| Regla | Nivel | Perfiles | Marca | No marca |
|---|---|---|---|---|
| `structure.implementation-detail` | `note` | `speckit`, `cherced`, `breve` | Rutas con número de línea (también en enlaces), tablas de archivos, bloques de shell y comandos en código en línea | Rutas sin línea, horas, versiones, puertos, código que no es shell, documentos sin perfil y las secciones de cierre como «Cómo quedó» |
| `structure.excludes-required` | `warning` | `cherced`, `breve` | «No incluye» que falta, está vacío o solo dice «Nada», «Ninguno» o «N/A» | El perfil `speckit`, cuya plantilla no trae la sección. En `breve`, la falta y el vacío siguen saliendo con sus reglas de antes |
| `structure.compound-criterion` | `note` | Todos | Criterios con dos metas numéricas distintas («300 ms o menos» y «por debajo del 1 %»), con dos resultados con verbo propio unidos por «y», o escenarios con dos acciones encadenadas | Una carga con su meta («5 s o menos para 10.000 pedidos»), enumeraciones, sujetos compuestos, lo que va entre paréntesis y, por defecto, dos resultados de una misma acción en un escenario |

- **Vocabulario como datos:** los verbos de resultado, los comparadores, los determinantes, los rellenos y los nombres
  de columna de archivos viven en los diccionarios; los lenguajes de shell, los comandos, las extensiones y las
  secciones de cierre, en los parámetros de cada regla.
- **Escenarios estrictos:** en BDD, varios efectos de una acción son una conducta, así que no se marcan. Para
  marcarlos, una regla propia con `id: structure.compound-criterion` y `params: { scenarioResults: true }`.
- **Ruido medido antes de publicar:** sobre las 49 specs de CHERCED-WORLD, el detalle de implementación salta en 12
  (20 notas), los criterios compuestos en 14 (34 notas) y «No incluye» en 24, todas specs `cherced` escritas antes de
  que la casa lo exigiera. Sobre la muestra de la demo del AI Lab, en español y en inglés, no dan ningún hallazgo.

## Capas C2 y C3: modelos fijados por revisión

`cotejo-semantic` no baja ni carga modelos: trabaja con los que recibe ya cargados. `SEMANTIC_MODELS` fija cada uno por
su revisión, el commit de Hugging Face, y por la variante int8 que se carga (`dtype: 'q8'`, el archivo
`onnx/model_quantized.onnx`):

| Capa | Modelo | Revisión | Tamaño |
|---|---|---|---|
| C2 | `Xenova/multilingual-e5-small` | `761b726dd34fb83930e26aab4e9ac3899aa1fa78` | 118 MB |
| C3 en español | `Xenova/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7` | `0864ced79bf1ef851bfaf9dd9de0aa54d735d9d0` | 339 MB |
| C3 en inglés | `Xenova/nli-deberta-v3-xsmall` | `2a4f614a701367a02d51389039afc998faeda637` | 87 MB |

En el navegador, el reporte dice la revisión y no el sha256. Transformers.js baja el archivo y se lo entrega a ONNX
Runtime, así que la página nunca tiene los bytes del modelo. Calcular el sha256 pediría bajarlo una segunda vez, o
releerlo de la caché del navegador, que puede estar apagada, llena o vacía, y tenerlo entero en memoria otra vez para
hashearlo. Por eso cada modelo se carga con su revisión y el adaptador la anota:

```ts
const { embeddings } = SEMANTIC_MODELS
const extractor = await pipeline('feature-extraction', embeddings.id, { dtype: embeddings.dtype, revision: embeddings.revision })
const embedder = transformersEmbedder(extractor, embeddings.id, { revision: embeddings.revision })
```

- **Lo que queda en el reporte:** `mergeFindings` guarda en `reproducibility.models` el `id`, `sha256: null` y la
  `revision`, y el Markdown muestra la revisión en lugar de «desconocido».
- **Por qué alcanza:** un commit de Hugging Face no cambia, y el puntero LFS de cada archivo grande guarda su sha256.
  Quien quiera el hash lo lee en el repo del modelo, en esa revisión, sin bajar nada.
- **En la CLI:** `--modelos` apunta a archivos ya bajados, así que la CLI sí calcula el sha256 y deja `revision: null`,
  porque no puede saber de qué commit salieron. Para que coincidan con la tabla, bájalos de esa revisión
  (`https://huggingface.co/<modelo>/resolve/<revisión>/<archivo>`).

## Medición

Todo se reproduce con `npm run bench`, `npm run bench:tokens` y `npm run bench:trace`. Los resultados están en
[`bench/results/`](./bench/results).

**Condiciones:** laptop con Intel Core i5-10300H (4 núcleos y 8 hilos), 32 GB de RAM, Windows 11 y Node 20.19.0, el
27 de noviembre de 2026. La máquina pudo estar compartida con otras sesiones, así que el tiempo de reloj es una cota
pesimista.

### Corpus sintético, tres semillas

El generador de la 014 ([`corpus/generar_corpus.py`](./corpus/generar_corpus.py)) se corre con las semillas 14, 41 y
47; [`corpus/semillas.json`](./corpus/semillas.json) fija las huellas, y la semilla 14 reproduce byte por byte las de la
medición de la 014. Cada spec tiene unas 10.000 líneas y 2.170 requisitos.

| Detector (C1) | Precisión | Recall | F1 | TP / FP / FN (las tres semillas) |
|---|---|---|---|---|
| ID repetido | 1,00 | 1,00 | 1,00 | 27 / 0 / 0 |
| Referencia rota (ID o ancla) | 1,00 | 1,00 | 1,00 | 72 / 0 / 0 |
| Duplicado exacto | 1,00 | 1,00 | 1,00 | 90 / 0 / 0 |
| Término vago (todas las reglas de lenguaje) | 1,00 | 1,00 | 1,00 | 174 / 0 / 0 |
| Acrónimo sin definir | 1,00 | 1,00 | 1,00 | 40 / 0 / 0 |
| Término del glosario sin uso | 1,00 | 1,00 | 1,00 | 6 / 0 / 0 |
| Contradicción de valor | 1,00 | 1,00 | 1,00 | 60 / 0 / 0 |
| Polaridad opuesta | 1,00 | 1,00 | 1,00 | 57 / 0 / 0 |
| Casi exacto por *shingles*, contra las paráfrasis | 0,00 | 0,00 | — | 0 / 4 / 119 |

- **El 1,00 es optimista.** El corpus sintético comparte autor con las reglas: sirve para ver que el mecanismo
  funciona, no para prometer esa precisión en specs reales.
- **Los casi exactos no encuentran paráfrasis**, ni deben: el corpus no siembra copias con cambios mínimos, y los 4
  hallazgos son «parecidos pero distintos» («el pedido» frente a «el pedido vencido»). Las paráfrasis son trabajo de C2
  y C3.
- **Lo que la verdad no etiqueta:** cada spec trae además unos 480 grupos de criterios repetidos sin ID, que salen como
  notas, y entre 459 y 480 requisitos que ningún criterio cita. No entran en la métrica.

| Semilla | Líneas | C1 en frío | C1 en caliente (mediana) | CPU en frío | RSS pico | Mismo hash (5 corridas y otro proceso) |
|---|---|---|---|---|---|---|
| 14 | 9.991 | 745 ms | 653 ms | 1.407 ms | 333 MB | sí |
| 41 | 9.996 | 784 ms | 705 ms | 1.391 ms | 334 MB | sí |
| 47 | 10.019 | 997 ms | 733 ms | 1.626 ms | 336 MB | sí |

La meta de SC-4707 para C1 es 1 s o menos con 10.000 líneas. El spike de la 014 midió 0,23 s de CPU con reglas más
simples y sin parser de Markdown.

**La 0.3.0, con la máquina cargada.** La medición del 2 de diciembre de 2026 (en [`bench/results/`](./bench/results))
se hizo con la CPU al 100 % por otras sesiones, así que sus tiempos (de 1.968 a 2.737 ms en frío) no se comparan con
los de la tabla. Las métricas por detector y los hallazgos de las tres semillas son los mismos de la 0.2.0. En la misma
tanda, alternando las dos versiones sobre las tres semillas, las medianas fueron de 1.431 a 1.926 ms con la 0.2.0 y de
1.291 a 1.766 ms con la 0.3.0: las tres reglas nuevas no se distinguen del ruido. Falta repetirla en una máquina quieta.

### Tokens que se ahorra el agente

Con el mismo estimador en los dos lados (cada palabra cuenta `ceil(largo / 4)` tokens y cada signo, 1), el resumen
compacto de cada spec de 10.000 líneas mide entre el 1,35 % y el 1,40 % de la spec: unos 5.000 tokens frente a unos
357.000. SC-4712 pide menos del 5 %.

### «Posiblemente implementado» contra el sitio

Veinte requisitos del portafolio (diez existen y diez no, de la medición de la 014) contra 958 archivos de `app`,
`components`, `lib` y `content` del repo de CHERCED-WORLD, en el commit `0cbf1b1`. La CI fija ese commit: el sitio
sigue creciendo y cada archivo nuevo mueve el ranking, así que medir contra su rama viva cambiaría la cifra sin que
Cotejo cambie.

| Variante | Existen y aparecen en los 5 primeros | No existen y no se afirma nada |
|---|---|---|
| BM25 sin puente | 4/10 | 9/10 |
| BM25 con léxico genérico es→en | 9/10 | 9/10 |
| BM25 con léxico y el glosario de la spec | 9/10 | 9/10 |

- El feed RSS sale primero con `app/[lang]/feed.xml/`. SC-4706 pide 8 de 10.
- **Es un techo optimista:** el léxico y el glosario se escribieron conociendo las veinte consultas, como el puente del
  spike.
- Las 20 consultas tardan menos de 0,1 s con el índice armado.

### Lo que falta medir

- **Corpus difícil** (P-4705): los 60 pares de requisitos que escribe el autor, reportados aparte. Pendiente, sin
  cifras.
- **PURE** (Ferrari, Spagnolo y Gnesi, RE 2017): se descarga al medir y no se versiona. Pendiente, sin cifras.
- **Capas C2 y C3 con modelos reales** (`multilingual-e5-small`, `mDeBERTa-v3-base-xnli` y `nli-deberta-v3-xsmall`):
  el código y sus pruebas con dobles están; los modelos no se descargaron en esta máquina. Las cifras de referencia son
  las del spike de la 014.

## Cambios

### 0.3.0

Tres reglas de oficio para specs, como datos y en los dos idiomas (ver «Reglas de oficio»), y un arreglo:

- `structure.implementation-detail` (nota): el detalle de implementación va en el plan;
- `structure.excludes-required` (advertencia): «No incluye» es obligatorio y nunca va vacío en `cherced` y `breve`. En
  `cherced`, la falta deja de salir como sección recomendada;
- `structure.compound-criterion` (nota): un criterio, una comprobación;
- el parser ya no se cae con un ítem de lista vacío, y una línea que empieza con «28.» dentro de un ítem sigue su texto
  en lugar de abrir una lista, como pide CommonMark.

El conjunto de reglas pasa a 1.1.0, así que cambia el `configHash` de todos los reportes. Las métricas del corpus
sintético no cambian.

### 0.2.0

Seis arreglos que salieron al usar la 0.1.0 dentro del portafolio, cada uno con su prueba de regresión:

- en inglés, «how many» es una pregunta y ya no sale como cantidad vaga;
- «800 per query» sale como número sin unidad en inglés, igual que en español;
- una tabla que repite IDs ya definidos los menciona y no los define otra vez;
- cuando un par es una contradicción de valor, ese hallazgo manda y el de casi duplicado no sale;
- `cotejo indexar` fecha el índice con el día local de quien lo genera, no con el de UTC;
- cada modelo de las capas semánticas va fijado por su revisión, y el reporte la dice en vez de «desconocido».

### 0.1.0

El primer release: el núcleo determinista, las capas semánticas opcionales, la trazabilidad, la CLI, la Action, el
servidor MCP y la skill.

## Desarrollo

```bash
npm ci
npm test
npm run lint
npm run typecheck
npm run bench
```

- Monorepo con npm workspaces: `cotejo-core`, `cotejo-semantic`, `cotejo-trace`, `cotejo` (CLI), `cotejo-mcp` y la
  Action.
- El corpus se genera con Python 3 (`npm run corpus`); la suite lo genera si falta y comprueba sus huellas.
- La prueba contra el sitio corre si encuentra su repo (`COTEJO_SITIO=<ruta>`); el CI lo baja en solo lectura.

## Origen y crédito

Cotejo convierte en producto la investigación y la medición de la propuesta 014 del portafolio
[CHERCED-WORLD](https://github.com/CHERCED-DEV/CHERCED-WORLD), de Camilo Hernandez (12 de noviembre de 2026):

- [propuesta](https://github.com/CHERCED-DEV/CHERCED-WORLD/blob/main/specs/014-gestor-de-specs/propuesta.md);
- [investigación](https://github.com/CHERCED-DEV/CHERCED-WORLD/blob/main/specs/014-gestor-de-specs/investigacion.md);
- [medición](https://github.com/CHERCED-DEV/CHERCED-WORLD/tree/main/specs/014-gestor-de-specs/medicion).

El generador del corpus sintético, la evaluación por detector y los veinte requisitos de la traza vienen de esa
medición. Las lecciones del spike están en el código: los límites de palabra van en Unicode, y las reglas de valor y de
polaridad van sobre la frase enmascarada, no sobre pares parecidos por coseno.

## Licencia

[MIT](./LICENSE).
