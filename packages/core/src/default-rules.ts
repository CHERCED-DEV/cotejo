import { ruleSetFromData, type RawRuleSet } from './rules-data.js'
import type { RuleSet } from './types.js'

const RAW: RawRuleSet = {
  "version": "1.1.0",
  "rules": [
    {
      "id": "conflict.polarity",
      "family": "polarity-conflict",
      "level": "error",
      "kind": "signal",
      "weight": 0.9,
      "params": {
        "minContentWords": 3
      },
      "why": {
        "es": "Las mismas palabras aparecen afirmadas y negadas ({affirmed} frente a {negated}).",
        "en": "The same words appear affirmed and negated ({affirmed} versus {negated})."
      },
      "howToRefute": {
        "es": "Si una es la excepción de la otra, escribe la condición que las separa.",
        "en": "If one is the exception to the other, write the condition that separates them."
      }
    },
    {
      "id": "conflict.value",
      "family": "value-conflict",
      "level": "error",
      "kind": "signal",
      "weight": 0.95,
      "params": {
        "minContentWords": 4
      },
      "why": {
        "es": "La misma frase fija valores distintos: {values}.",
        "en": "The same sentence sets different values: {values}."
      },
      "howToRefute": {
        "es": "Si aplican a perfiles, canales o casos distintos, dilo en el texto o márcalo como excepción.",
        "en": "If they apply to different profiles, channels or cases, say so in the text or mark it as an exception."
      }
    },
    {
      "id": "coverage.criterion-without-requirement",
      "family": "coverage",
      "level": "error",
      "kind": "fact",
      "weight": 1,
      "profiles": [
        "breve"
      ],
      "why": {
        "es": "El criterio {criterion} no cubre ningún requisito.",
        "en": "Criterion {criterion} covers no requirement."
      },
      "howToRefute": {
        "es": "Agrega los R-n que verifica, por ejemplo «(cubre R-1)».",
        "en": "Add the R-n it verifies, for example «(covers R-1)»."
      }
    },
    {
      "id": "coverage.requirement-without-criterion",
      "family": "coverage",
      "level": "warning",
      "kind": "fact",
      "weight": 1,
      "profiles": [
        "breve"
      ],
      "why": {
        "es": "El requisito {id} no tiene ningún criterio que lo cubra.",
        "en": "Requirement {id} has no criterion that covers it."
      },
      "howToRefute": {
        "es": "Agrega un criterio con «dado, cuando, entonces» que lo verifique.",
        "en": "Add a given-when-then criterion that verifies it."
      }
    },
    {
      "id": "coverage.unknown-requirement",
      "family": "coverage",
      "level": "error",
      "kind": "fact",
      "weight": 1,
      "profiles": [
        "breve"
      ],
      "why": {
        "es": "El criterio {criterion} cubre {ref}, que no existe.",
        "en": "Criterion {criterion} covers {ref}, which does not exist."
      },
      "howToRefute": {
        "es": "Corrige el ID del requisito que cubre o agrega el requisito que falta.",
        "en": "Fix the ID of the requirement it covers or add the missing requirement."
      }
    },
    {
      "id": "duplicates.exact",
      "family": "duplicates",
      "level": "warning",
      "kind": "fact",
      "weight": 1,
      "params": {
        "minWords": 4,
        "unlabeledSeverity": "note"
      },
      "why": {
        "es": "El mismo texto aparece {copies} veces.",
        "en": "The same text appears {copies} times."
      },
      "howToRefute": {
        "es": "Si es el mismo requisito, deja uno y cita su ID donde haga falta. Si aplican a contextos distintos, dilo en el texto.",
        "en": "If it is the same requirement, keep one and cite its ID where needed. If they apply to different contexts, say so in the text."
      }
    },
    {
      "id": "duplicates.near-exact",
      "family": "duplicates",
      "level": "warning",
      "kind": "signal",
      "weight": 0.8,
      "params": {
        "threshold": 0.9,
        "shingle": 5,
        "minWords": 4
      },
      "why": {
        "es": "Dos unidades son casi iguales (Jaccard {jaccard} con shingles de {shingle} caracteres; umbral {threshold}).",
        "en": "Two units are nearly identical (Jaccard {jaccard} with {shingle}-character shingles; threshold {threshold})."
      },
      "howToRefute": {
        "es": "Si la diferencia es intencional, hazla explícita. Si es una copia con un cambio mínimo, unifícalas.",
        "en": "If the difference is intentional, make it explicit. If it is a copy with a minimal change, merge them."
      }
    },
    {
      "id": "glossary.term-variant",
      "family": "glossary",
      "level": "note",
      "kind": "signal",
      "weight": 0.6,
      "why": {
        "es": "El término «{term}» aparece también escrito como {variants}.",
        "en": "The term «{term}» also appears written as {variants}."
      },
      "howToRefute": {
        "es": "Si es el mismo concepto, usa una sola forma en toda la spec.",
        "en": "If it is the same concept, use a single spelling throughout the spec."
      }
    },
    {
      "id": "glossary.undefined-acronym",
      "family": "glossary",
      "level": "warning",
      "kind": "signal",
      "weight": 0.8,
      "why": {
        "es": "El acrónimo {acronym} se usa {occurrences} veces y no está definido.",
        "en": "Acronym {acronym} is used {occurrences} times and is not defined."
      },
      "howToRefute": {
        "es": "Defínelo en el glosario o la primera vez que aparece, con la forma «Nombre completo (SIGLA)».",
        "en": "Define it in the glossary or on first use, as «Full name (ACRONYM)»."
      }
    },
    {
      "id": "glossary.unused-acronym",
      "family": "glossary",
      "level": "note",
      "kind": "signal",
      "weight": 0.5,
      "why": {
        "es": "Se define el acrónimo {term} y la spec no lo usa.",
        "en": "Acronym {term} is defined and the spec does not use it."
      },
      "howToRefute": {
        "es": "Si no se usa, quítalo de la lista de acrónimos.",
        "en": "If it is not used, remove it from the acronym list."
      }
    },
    {
      "id": "glossary.unused-term",
      "family": "glossary",
      "level": "note",
      "kind": "signal",
      "weight": 0.6,
      "why": {
        "es": "El glosario define «{term}» y la spec no lo usa.",
        "en": "The glossary defines «{term}» and the spec does not use it."
      },
      "howToRefute": {
        "es": "Si la spec usa un sinónimo, unifica el término. Si sobra, quítalo del glosario.",
        "en": "If the spec uses a synonym, unify the term. If it is not needed, remove it from the glossary."
      }
    },
    {
      "id": "ids.criterion-without-requirement",
      "family": "ids",
      "level": "note",
      "kind": "signal",
      "weight": 0.5,
      "why": {
        "es": "El criterio {criterion} no cita ningún requisito, aunque otros criterios sí lo hacen.",
        "en": "Criterion {criterion} cites no requirement, although other criteria do."
      },
      "howToRefute": {
        "es": "Cita el requisito que verifica o explica por qué es un criterio transversal.",
        "en": "Cite the requirement it verifies or explain why it is a cross-cutting criterion."
      }
    },
    {
      "id": "ids.duplicate",
      "family": "ids",
      "level": "error",
      "kind": "fact",
      "weight": 1,
      "why": {
        "es": "El ID {id} está definido {definitions} veces.",
        "en": "ID {id} is defined {definitions} times."
      },
      "howToRefute": {
        "es": "Si son el mismo requisito, deja una sola definición. Si son distintos, dale a uno un ID nuevo.",
        "en": "If they are the same requirement, keep a single definition. If they differ, give one of them a new ID."
      }
    },
    {
      "id": "ids.format",
      "family": "ids",
      "level": "note",
      "kind": "signal",
      "weight": 0.5,
      "why": {
        "es": "{id} usa {digits} dígitos y la mayoría de los {prefix} usa {expectedDigits}.",
        "en": "{id} uses {digits} digits while most {prefix} IDs use {expectedDigits}."
      },
      "howToRefute": {
        "es": "Si el ancho distinto es intencional (otra familia de IDs), usa otro prefijo.",
        "en": "If the different width is intentional (another ID family), use another prefix."
      }
    },
    {
      "id": "ids.requirement-without-criterion",
      "family": "ids",
      "level": "note",
      "kind": "signal",
      "weight": 0.5,
      "why": {
        "es": "Ningún criterio cita el requisito {id}.",
        "en": "No criterion cites requirement {id}."
      },
      "howToRefute": {
        "es": "Si otro criterio lo cubre sin citarlo, agrega el ID. Si se verifica de otra forma, dilo en el requisito.",
        "en": "If another criterion covers it without citing it, add the ID. If it is verified another way, say so in the requirement."
      }
    },
    {
      "id": "language.and-or",
      "family": "language",
      "level": "warning",
      "kind": "signal",
      "weight": 0.7,
      "extends": "existence",
      "tokens": "andOr",
      "why": {
        "es": "«{term}» admite dos lecturas: una, otra o las dos.",
        "en": "«{term}» allows two readings: one, the other or both."
      },
      "howToRefute": {
        "es": "Escribe «A, B o ambas» o separa en dos requisitos. Si el término está definido con una cifra en otra parte, cita esa definición.",
        "en": "Write «A, B or both» or split it into two requirements. If the term is defined with a figure elsewhere, cite that definition."
      }
    },
    {
      "id": "language.loophole",
      "family": "language",
      "level": "warning",
      "kind": "signal",
      "weight": 0.7,
      "extends": "existence",
      "tokens": "loopholes",
      "why": {
        "es": "«{term}» es una escapatoria: deja la obligación a criterio de quien implementa.",
        "en": "«{term}» is a loophole: it leaves the obligation to the implementer."
      },
      "howToRefute": {
        "es": "Di cuándo aplica y cuándo no, o quita la condición. Si el término está definido con una cifra en otra parte, cita esa definición.",
        "en": "Say when it applies and when it does not, or remove the condition. If the term is defined with a figure elsewhere, cite that definition."
      }
    },
    {
      "id": "language.open-ended",
      "family": "language",
      "level": "warning",
      "kind": "signal",
      "weight": 0.7,
      "extends": "existence",
      "tokens": "openEnded",
      "why": {
        "es": "«{term}» deja la lista abierta: no se sabe qué más incluye.",
        "en": "«{term}» leaves the list open: nobody knows what else it includes."
      },
      "howToRefute": {
        "es": "Cierra la lista o remite a la fuente que la completa. Si el término está definido con una cifra en otra parte, cita esa definición.",
        "en": "Close the list or point to the source that completes it. If the term is defined with a figure elsewhere, cite that definition."
      }
    },
    {
      "id": "language.subjective",
      "family": "language",
      "level": "warning",
      "kind": "signal",
      "weight": 0.7,
      "extends": "existence",
      "tokens": "subjective",
      "why": {
        "es": "«{term}» es subjetivo: depende de quién lo juzgue.",
        "en": "«{term}» is subjective: it depends on who judges it."
      },
      "howToRefute": {
        "es": "Di cómo se mide: una tarea, un tiempo o una tasa de éxito con personas reales. Si el término está definido con una cifra en otra parte, cita esa definición.",
        "en": "Say how it is measured: a task, a time or a success rate with real people. If the term is defined with a figure elsewhere, cite that definition."
      }
    },
    {
      "id": "language.superlative",
      "family": "language",
      "level": "warning",
      "kind": "signal",
      "weight": 0.7,
      "extends": "existence",
      "tokens": "superlatives",
      "why": {
        "es": "«{term}» es un superlativo que no se puede comprobar.",
        "en": "«{term}» is a superlative that cannot be checked."
      },
      "howToRefute": {
        "es": "Cámbialo por la meta concreta contra la que se compara. Si el término está definido con una cifra en otra parte, cita esa definición.",
        "en": "Replace it with the concrete target it is compared against. If the term is defined with a figure elsewhere, cite that definition."
      }
    },
    {
      "id": "language.vague-quantifier",
      "family": "language",
      "level": "note",
      "kind": "signal",
      "weight": 0.5,
      "extends": "existence",
      "tokens": "vagueQuantifiers",
      "why": {
        "es": "«{term}» es una cantidad sin número.",
        "en": "«{term}» is a quantity without a number."
      },
      "howToRefute": {
        "es": "Si la cantidad importa para verificar, escribe el número o el rango.",
        "en": "If the quantity matters for verification, write the number or the range."
      }
    },
    {
      "id": "language.vague",
      "family": "language",
      "level": "warning",
      "kind": "signal",
      "weight": 0.7,
      "extends": "existence",
      "tokens": "vague",
      "why": {
        "es": "«{term}» es vago: no se puede verificar con una prueba.",
        "en": "«{term}» is vague: no test can verify it."
      },
      "howToRefute": {
        "es": "Reemplázalo por un valor medible (por ejemplo, «en 300 ms o menos en el percentil 95»). Si el término está definido con una cifra en otra parte, cita esa definición.",
        "en": "Replace it with a measurable value (for example, «in 300 ms or less at the 95th percentile»). If the term is defined with a figure elsewhere, cite that definition."
      }
    },
    {
      "id": "numbers.mixed-units",
      "family": "numbers",
      "level": "note",
      "kind": "signal",
      "weight": 0.5,
      "why": {
        "es": "La misma frase expresa el mismo valor con unidades distintas: {values}.",
        "en": "The same sentence expresses the same value with different units: {values}."
      },
      "howToRefute": {
        "es": "No es una contradicción, pero conviene usar una sola unidad para que nadie dude.",
        "en": "It is not a contradiction, but a single unit avoids doubt."
      }
    },
    {
      "id": "numbers.unitless-dimension",
      "family": "numbers",
      "level": "warning",
      "kind": "signal",
      "weight": 0.7,
      "why": {
        "es": "El número {number} acompaña a una magnitud con dimensión (tiempo, tamaño, memoria…) y no trae unidad.",
        "en": "Number {number} goes with a dimensioned quantity (time, size, memory…) and has no unit."
      },
      "howToRefute": {
        "es": "Agrega la unidad (ms, s, MB…). Si es un conteo, nombra qué se cuenta.",
        "en": "Add the unit (ms, s, MB…). If it is a count, name what is being counted."
      }
    },
    {
      "id": "references.broken-anchor",
      "family": "references",
      "level": "error",
      "kind": "fact",
      "weight": 1,
      "why": {
        "es": "El enlace {ref} no apunta a ningún título ni ancla del documento.",
        "en": "Link {ref} does not point to any heading or anchor in the document."
      },
      "howToRefute": {
        "es": "Corrige el ancla con el título actual, o agrega un ancla explícita donde debe llegar.",
        "en": "Fix the anchor with the current heading, or add an explicit anchor where it should land."
      }
    },
    {
      "id": "references.missing-file",
      "family": "references",
      "level": "error",
      "kind": "fact",
      "weight": 1,
      "why": {
        "es": "El enlace apunta a {ref}, que no existe en el repo.",
        "en": "The link points to {ref}, which does not exist in the repository."
      },
      "howToRefute": {
        "es": "Corrige la ruta relativa o quita el enlace si el archivo se borró a propósito.",
        "en": "Fix the relative path or remove the link if the file was deleted on purpose."
      }
    },
    {
      "id": "references.unknown-id",
      "family": "references",
      "level": "error",
      "kind": "fact",
      "weight": 1,
      "why": {
        "es": "Se cita {ref}, pero ese ID no está definido en el documento.",
        "en": "{ref} is cited, but that ID is not defined in the document."
      },
      "howToRefute": {
        "es": "Si el ID vive en otro documento, enlázalo con su ruta. Si cambió de nombre, corrige la cita.",
        "en": "If the ID lives in another document, link it with its path. If it was renamed, fix the citation."
      }
    },
    {
      "id": "semantic.contradiction",
      "family": "polarity-conflict",
      "level": "note",
      "kind": "signal",
      "weight": 0.5,
      "layers": [
        "C2",
        "C3"
      ],
      "params": {
        "contradiction": 0.9
      },
      "why": {
        "es": "Candidato a contradicción semántica (puesto {rank}): probabilidad de contradicción {contradiction}. Es un orden para revisar, no un veredicto.",
        "en": "Semantic contradiction candidate (rank {rank}): contradiction probability {contradiction}. It is a ranking to review, not a verdict."
      },
      "howToRefute": {
        "es": "Léelos juntos: si se contradicen, decide cuál vale; si no, descártalo en la línea base.",
        "en": "Read them together: if they contradict each other, decide which one holds; if not, dismiss it in the baseline."
      }
    },
    {
      "id": "semantic.near-duplicate",
      "family": "duplicates",
      "level": "note",
      "kind": "signal",
      "weight": 0.5,
      "layers": [
        "C2",
        "C3"
      ],
      "params": {
        "k": 5,
        "cosine": 0.86,
        "entailment": 0.5
      },
      "why": {
        "es": "Candidato a casi duplicado (puesto {rank}): coseno {cosine}, implicación en los dos sentidos {entailment}. Es un orden para revisar, no un veredicto.",
        "en": "Near-duplicate candidate (rank {rank}): cosine {cosine}, two-way entailment {entailment}. It is a ranking to review, not a verdict."
      },
      "howToRefute": {
        "es": "Léelos juntos: si dicen lo mismo, unifícalos; si no, descártalo en la línea base.",
        "en": "Read them together: if they say the same thing, merge them; if not, dismiss it in the baseline."
      }
    },
    {
      "id": "structure.compound-criterion",
      "family": "structure",
      "level": "note",
      "kind": "signal",
      "weight": 0.6,
      "params": {
        "window": 4,
        "scenarioResults": false,
        "thenWords": [
          "entonces",
          "then"
        ],
        "es.labeled": "El criterio {criterion}",
        "en.labeled": "Criterion {criterion}",
        "es.unlabeled": "El criterio de la línea {line}",
        "en.unlabeled": "The criterion on line {line}",
        "es.scenario": "El escenario de la línea {line}",
        "en.scenario": "The scenario on line {line}",
        "es.figures": "dos metas, «{first}» y «{second}»",
        "en.figures": "two targets, «{first}» and «{second}»",
        "es.results": "dos resultados, «{first}» y «{second}»",
        "en.results": "two outcomes, «{first}» and «{second}»",
        "es.actions": "dos acciones con su resultado, «{first}» y «{second}»",
        "en.actions": "two actions with their outcome, «{first}» and «{second}»"
      },
      "why": {
        "es": "{subject} junta {problem}: si falla, no dice cuál de las dos comprobaciones no se cumplió.",
        "en": "{subject} joins {problem}: when it fails, it does not say which of the two checks was missed."
      },
      "howToRefute": {
        "es": "Pártelo en dos criterios, uno por comprobación. Si las dos partes son una sola conducta vista de dos lados (un mensaje y su código, por ejemplo), déjalo y acéptalo en la línea base.",
        "en": "Split it into two criteria, one per check. If both parts are one behavior seen from two sides (a message and its code, for example), keep it and accept it in the baseline."
      }
    },
    {
      "id": "structure.empty-excludes",
      "family": "structure",
      "level": "error",
      "kind": "fact",
      "weight": 1,
      "profiles": [
        "breve"
      ],
      "why": {
        "es": "«{section}» está vacío: la spec no dice qué queda fuera.",
        "en": "«{section}» is empty: the spec does not say what is left out."
      },
      "howToRefute": {
        "es": "Agrega al menos un punto con lo que no se hará en esta entrega.",
        "en": "Add at least one item with what this delivery will not do."
      }
    },
    {
      "id": "structure.empty-section",
      "family": "structure",
      "level": "warning",
      "kind": "fact",
      "weight": 1,
      "why": {
        "es": "La sección «{section}» no tiene contenido.",
        "en": "The «{section}» section has no content."
      },
      "howToRefute": {
        "es": "Si queda vacía a propósito, escribe por qué en una línea. Si no aplica, quítala.",
        "en": "If it is empty on purpose, say why in one line. If it does not apply, remove it."
      }
    },
    {
      "id": "structure.excludes-required",
      "family": "structure",
      "level": "warning",
      "kind": "fact",
      "weight": 1,
      "profiles": [
        "cherced",
        "breve"
      ],
      "params": {
        "es.missing": "Falta la sección «No incluye»",
        "en.missing": "The «Out of scope» section is missing",
        "es.empty": "La sección «{section}» está vacía",
        "en.empty": "The «{section}» section is empty",
        "es.placeholder": "La sección «{section}» solo dice «{detail}»",
        "en.placeholder": "The «{section}» section only says «{detail}»"
      },
      "why": {
        "es": "{problem}: la spec no dice qué deja fuera esta entrega, y lo que no se deja fuera por escrito termina dentro.",
        "en": "{problem}: the spec does not say what this delivery leaves out, and what is not ruled out in writing ends up in."
      },
      "howToRefute": {
        "es": "Escribe al menos un punto con algo concreto que esta entrega no hará, y por qué. Si de verdad no queda nada fuera, dilo con la razón («Nada: es un arreglo de una línea»).",
        "en": "Write at least one item with something concrete this delivery will not do, and why. If nothing is really left out, say so with the reason («Nothing: it is a one-line fix»)."
      }
    },
    {
      "id": "structure.implementation-detail",
      "family": "structure",
      "level": "note",
      "kind": "fact",
      "weight": 1,
      "profiles": [
        "speckit",
        "cherced",
        "breve"
      ],
      "params": {
        "minFileRows": 2,
        "shellLanguages": [
          "bash",
          "sh",
          "shell",
          "zsh",
          "fish",
          "console",
          "terminal",
          "shell-session",
          "sh-session",
          "powershell",
          "pwsh",
          "ps1",
          "cmd",
          "bat",
          "batch"
        ],
        "shellCommands": [
          "npm",
          "npx",
          "pnpm",
          "yarn",
          "bun",
          "node",
          "deno",
          "git",
          "gh",
          "docker",
          "kubectl",
          "helm",
          "curl",
          "wget",
          "pip",
          "pip3",
          "python",
          "python3",
          "uv",
          "cargo",
          "make",
          "cd",
          "ls",
          "mkdir",
          "rm",
          "cp",
          "mv",
          "sudo",
          "brew",
          "apt",
          "apt-get",
          "az",
          "aws",
          "gcloud",
          "terraform",
          "vercel",
          "dotnet",
          "mvn",
          "gradle",
          "tsc",
          "vitest",
          "playwright",
          "eslint"
        ],
        "fileExtensions": [
          "ts",
          "tsx",
          "js",
          "jsx",
          "mjs",
          "cjs",
          "json",
          "md",
          "mdx",
          "yml",
          "yaml",
          "py",
          "ipynb",
          "css",
          "scss",
          "html",
          "sh",
          "ps1",
          "sql",
          "toml",
          "txt",
          "go",
          "rs",
          "java",
          "kt",
          "swift",
          "cs",
          "rb",
          "php",
          "vue",
          "svelte",
          "xml",
          "csv",
          "lock"
        ],
        "skipSections": [
          "Cómo quedó",
          "Cómo quedaron",
          "How it turned out",
          "Notas de implementación",
          "Implementation notes"
        ],
        "es.path-line": "una ruta con número de línea («{detail}»)",
        "en.path-line": "a file path with a line number («{detail}»)",
        "es.file-table": "una tabla de archivos («{detail}»)",
        "en.file-table": "a table of files («{detail}»)",
        "es.shell-block": "un bloque de terminal («{detail}»)",
        "en.shell-block": "a terminal block («{detail}»)",
        "es.command": "un comando de terminal («{detail}»)",
        "en.command": "a terminal command («{detail}»)"
      },
      "why": {
        "es": "La spec trae {problem}: es detalle de implementación y va en el plan.",
        "en": "The spec carries {problem}: it is an implementation detail and belongs in the plan."
      },
      "howToRefute": {
        "es": "Muévelo al plan y deja en la spec qué se pide y por qué. Si es la referencia que define el requisito (el contrato de otra spec, por ejemplo), acéptalo en la línea base.",
        "en": "Move it to the plan and keep in the spec what is asked and why. If it is the reference that defines the requirement (another spec's contract, for example), accept it in the baseline."
      }
    },
    {
      "id": "structure.missing-section",
      "family": "structure",
      "level": "warning",
      "kind": "fact",
      "weight": 1,
      "params": {
        "speckit.required": [
          "userScenarios|stories",
          "requirements|functionalRequirements",
          "successCriteria"
        ],
        "speckit.recommended": [
          "edgeCases",
          "functionalRequirements"
        ],
        "cherced.required": [
          "requirements|functionalRequirements"
        ],
        "cherced.recommended": [
          "successCriteria",
          "questions"
        ],
        "breve.required": [
          "title",
          "problem",
          "inScope",
          "outOfScope",
          "requirements|functionalRequirements",
          "criteria|acceptanceCriteria|successCriteria"
        ],
        "breve.recommended": [
          "questions"
        ]
      },
      "why": {
        "es": "Falta la sección «{section}», que el perfil {profile} espera ({requirement}).",
        "en": "The «{section}» section that the {profile} profile expects is missing ({requirement})."
      },
      "howToRefute": {
        "es": "Si la sección existe con otro título, renómbrala o agrega el título como alias en el diccionario de secciones. Si no aplica a esta spec, analízala con otro perfil.",
        "en": "If the section exists under another title, rename it or add that title as an alias in the section dictionary. If it does not apply to this spec, analyze it with another profile."
      }
    },
    {
      "id": "structure.needs-clarification",
      "family": "structure",
      "level": "warning",
      "kind": "fact",
      "weight": 1,
      "why": {
        "es": "Queda una marca de aclaración pendiente: «{marker}».",
        "en": "A pending clarification marker remains: «{marker}»."
      },
      "howToRefute": {
        "es": "Resuelve la pregunta y borra la marca, o pásala a las preguntas abiertas con su valor por defecto.",
        "en": "Resolve the question and remove the marker, or move it to the open questions with its default value."
      }
    },
    {
      "id": "structure.pending-marker",
      "family": "structure",
      "level": "warning",
      "kind": "fact",
      "weight": 1,
      "why": {
        "es": "Queda un marcador pendiente: «{marker}».",
        "en": "A pending marker remains: «{marker}»."
      },
      "howToRefute": {
        "es": "Completa el dato o conviértelo en una pregunta abierta con dueño y valor por defecto.",
        "en": "Fill in the value or turn it into an open question with an owner and a default."
      }
    },
    {
      "id": "structure.question-without-default",
      "family": "structure",
      "level": "warning",
      "kind": "fact",
      "weight": 1,
      "profiles": [
        "breve"
      ],
      "why": {
        "es": "La pregunta {question} no tiene valor por defecto.",
        "en": "Question {question} has no default value."
      },
      "howToRefute": {
        "es": "Agrega «Por defecto: …» para que la spec se pueda implementar aunque nadie responda.",
        "en": "Add «Default: …» so the spec can be implemented even if nobody answers."
      }
    },
    {
      "id": "trace.possibly-implemented",
      "family": "coverage",
      "level": "note",
      "kind": "signal",
      "weight": 0.5,
      "layers": [
        "C4"
      ],
      "params": {
        "top": 3,
        "magnetPenalty": 0.5
      },
      "why": {
        "es": "Posiblemente implementado: revisa {files} (términos: {terms}). No es una afirmación de que ya existe.",
        "en": "Possibly implemented: check {files} (terms: {terms}). It does not claim that it already exists."
      },
      "howToRefute": {
        "es": "Abre los archivos: si no implementan el requisito, descártalo en la línea base.",
        "en": "Open the files: if they do not implement the requirement, dismiss it in the baseline."
      }
    }
  ],
  "dictionaries": {
    "es": {
      "vague": [
        "r[aá]pid[oa]s?",
        "r[aá]pidamente",
        "veloz",
        "veloces",
        "[aá]gil(es)?",
        "eficientes?",
        "eficientemente",
        "adecuad[oa]s?",
        "adecuadamente",
        "apropiad[oa]s?",
        "apropiadamente",
        "suficientes?",
        "suficientemente",
        "razonables?",
        "razonablemente",
        "oportun[oa]s?",
        "oportunamente",
        "robust[oa]s?",
        "flexibles?",
        "escalables?",
        "aproximadamente",
        "alrededor de",
        "normalmente",
        "generalmente",
        "habitualmente",
        "lo antes posible",
        "a la brevedad",
        "alto rendimiento",
        "buen rendimiento",
        "alta disponibilidad",
        "bajo costo"
      ],
      "subjective": [
        "f[aá]cil(es)? de usar",
        "f[aá]cil(es)?",
        "f[aá]cilmente",
        "intuitiv[oa]s?",
        "intuitivamente",
        "amigables?",
        "agradables?",
        "atractiv[oa]s?",
        "elegantes?",
        "bonit[oa]s?",
        "sencill[oa]s?",
        "sin fricci[oó]n",
        "transparente para el usuario"
      ],
      "loopholes": [
        "si es posible",
        "de ser posible",
        "en lo posible",
        "en la medida de lo posible",
        "hasta donde sea posible",
        "seg[uú]n corresponda",
        "cuando corresponda",
        "seg[uú]n sea necesario",
        "cuando sea necesario",
        "si es necesario",
        "de ser necesario",
        "si aplica",
        "cuando aplique",
        "cuando proceda",
        "si procede",
        "seg[uú]n el caso"
      ],
      "superlatives": [
        "(el|la|los|las) mejor(es)?",
        "[oó]ptim[oa]s?",
        "[oó]ptimamente",
        "perfect[oa]s?",
        "perfectamente",
        "insuperables?",
        "de clase mundial",
        "de primer nivel"
      ],
      "openEnded": [
        "etc\\.?",
        "entre otros",
        "entre otras",
        "y otros",
        "y otras",
        "y dem[aá]s",
        "y similares",
        "y as[ií] sucesivamente"
      ],
      "andOr": [
        "y/o",
        "o/y"
      ],
      "vagueQuantifiers": [
        "vari[oa]s",
        "algun[oa]s",
        "much[oa]s",
        "poc[oa]s",
        "bastantes",
        "numeros[oa]s",
        "divers[oa]s",
        "ciert[oa]s"
      ],
      "negations": [
        "no",
        "nunca",
        "jamás",
        "ningún",
        "ninguna",
        "ninguno",
        "tampoco",
        "nadie",
        "ni"
      ],
      "modals": [
        "debe",
        "deben",
        "deberá",
        "deberán",
        "debería",
        "deberían",
        "puede",
        "pueden",
        "podrá",
        "podrán",
        "podría",
        "podrían",
        "poder",
        "pueda",
        "puedan",
        "permitir",
        "permita",
        "permitan",
        "permite",
        "permiten"
      ],
      "stopwords": [
        "el",
        "la",
        "los",
        "las",
        "lo",
        "un",
        "una",
        "unos",
        "unas",
        "de",
        "del",
        "al",
        "a",
        "en",
        "y",
        "e",
        "o",
        "u",
        "que",
        "con",
        "por",
        "para",
        "se",
        "su",
        "sus",
        "es",
        "son",
        "ser",
        "sea",
        "como",
        "más",
        "pero",
        "si",
        "entre",
        "sobre",
        "sin",
        "desde",
        "hasta",
        "cuando",
        "donde",
        "cual",
        "cuales",
        "este",
        "esta",
        "estos",
        "estas",
        "ese",
        "esa",
        "eso",
        "esto",
        "le",
        "les",
        "ya",
        "muy",
        "también",
        "solo",
        "sólo",
        "siempre",
        "todo",
        "toda",
        "todos",
        "todas",
        "cada",
        "mismo",
        "misma",
        "hay",
        "ha",
        "han",
        "fue",
        "será",
        "está",
        "están",
        "sistema"
      ],
      "knownAcronyms": [
        "API",
        "URL",
        "URI",
        "HTTP",
        "HTTPS",
        "HTML",
        "CSS",
        "JSON",
        "XML",
        "YAML",
        "CSV",
        "PDF",
        "SQL",
        "ID",
        "UI",
        "UX",
        "OK",
        "CPU",
        "GPU",
        "RAM",
        "UTF",
        "ASCII",
        "ISO",
        "IEEE",
        "RFC",
        "USD",
        "EUR",
        "COP",
        "MIT",
        "PR",
        "CI",
        "SDK",
        "CLI",
        "IDE",
        "USB",
        "SVG",
        "PNG",
        "JPG",
        "JPEG",
        "GIF",
        "EE",
        "UU",
        "IA",
        "README",
        "LICENSE",
        "CHANGELOG",
        "MAJOR",
        "MINOR",
        "PATCH"
      ],
      "dimensionWords": [
        "tiempo",
        "duración",
        "latencia",
        "timeout",
        "espera",
        "expiración",
        "expirar",
        "expira",
        "vencimiento",
        "vencer",
        "vence",
        "plazo",
        "intervalo",
        "frecuencia",
        "periodo",
        "período",
        "retención",
        "tamaño",
        "peso",
        "memoria",
        "almacenamiento",
        "ancho",
        "velocidad",
        "capacidad",
        "longitud",
        "distancia",
        "altura",
        "resolución",
        "ttl",
        "ventana",
        "demora",
        "retraso"
      ],
      "labelWords": [
        "percentil",
        "versión",
        "v",
        "paso",
        "nivel",
        "fase",
        "ola",
        "sección",
        "línea",
        "página",
        "capítulo",
        "artículo",
        "módulo",
        "número",
        "ítem",
        "punto",
        "figura",
        "tabla",
        "anexo",
        "semilla",
        "historia",
        "prioridad",
        "release",
        "sprint",
        "iteración",
        "ronda",
        "ley",
        "decreto",
        "iso",
        "rfc",
        "node",
        "python",
        "top",
        "k",
        "spec"
      ],
      "pendingMarkers": [
        "TBD",
        "TODO",
        "FIXME",
        "TBC",
        "por definir",
        "a definir",
        "pendiente de definir",
        "por confirmar"
      ],
      "clarificationMarkers": [
        "NEEDS CLARIFICATION",
        "NECESITA ACLARACIÓN",
        "REQUIERE ACLARACIÓN",
        "ACLARAR"
      ],
      "defaultMarkers": [
        "por defecto",
        "valor por defecto",
        "predeterminado"
      ],
      "resultVerbs": [
        "muestra",
        "muestran",
        "ve",
        "ven",
        "oye",
        "oyen",
        "recibe",
        "reciben",
        "guarda",
        "guardan",
        "devuelve",
        "devuelven",
        "responde",
        "responden",
        "aparece",
        "aparecen",
        "desaparece",
        "desaparecen",
        "queda",
        "quedan",
        "sale",
        "salen",
        "cambia",
        "cambian",
        "envía",
        "envían",
        "registra",
        "registran",
        "crea",
        "crean",
        "borra",
        "borran",
        "elimina",
        "eliminan",
        "abre",
        "abren",
        "cierra",
        "cierran",
        "rechaza",
        "rechazan",
        "acepta",
        "aceptan",
        "marca",
        "marcan",
        "redirige",
        "redirigen",
        "carga",
        "cargan",
        "descarga",
        "descargan",
        "exporta",
        "exportan",
        "valida",
        "validan",
        "bloquea",
        "bloquean",
        "notifica",
        "notifican",
        "avisa",
        "avisan",
        "anuncia",
        "anuncian",
        "dice",
        "dicen",
        "informa",
        "informan",
        "explica",
        "explican",
        "confirma",
        "confirman",
        "calcula",
        "calculan",
        "recalcula",
        "recalculan",
        "falla",
        "fallan",
        "tarda",
        "tardan",
        "termina",
        "terminan",
        "cumple",
        "cumplen",
        "contiene",
        "contienen",
        "incluye",
        "incluyen",
        "conserva",
        "conservan",
        "mantiene",
        "mantienen",
        "actualiza",
        "actualizan",
        "publica",
        "publican",
        "inicia",
        "inician",
        "empieza",
        "empiezan",
        "detiene",
        "detienen",
        "retoma",
        "retoman",
        "vuelve",
        "vuelven",
        "regresa",
        "regresan",
        "lee",
        "leen",
        "escribe",
        "escriben",
        "pide",
        "piden",
        "cobra",
        "cobran",
        "genera",
        "generan",
        "produce",
        "producen",
        "llega",
        "llegan",
        "lleva",
        "llevan",
        "encuentra",
        "encuentran",
        "ofrece",
        "ofrecen",
        "emite",
        "emiten",
        "reporta",
        "reportan",
        "anota",
        "anotan",
        "imprime",
        "imprimen",
        "oculta",
        "ocultan",
        "resalta",
        "resaltan",
        "activa",
        "activan",
        "desactiva",
        "desactivan",
        "reintenta",
        "reintentan",
        "recupera",
        "recuperan",
        "restaura",
        "restauran",
        "reemplaza",
        "reemplazan",
        "agrega",
        "agregan",
        "quita",
        "quitan",
        "pasa",
        "pasan",
        "sube",
        "suben",
        "sigue",
        "siguen",
        "salta",
        "saltan",
        "indica",
        "indican",
        "sugiere",
        "sugieren",
        "niega",
        "niegan",
        "trata",
        "tratan",
        "usa",
        "usan",
        "tiene",
        "tienen",
        "hay",
        "es",
        "son",
        "está",
        "están"
      ],
      "comparatorsBefore": [
        "menos de",
        "menos del",
        "más de",
        "más del",
        "no más de",
        "no menos de",
        "al menos",
        "por lo menos",
        "como máximo",
        "como mínimo",
        "a lo sumo",
        "un máximo de",
        "un mínimo de",
        "máximo de",
        "mínimo de",
        "máximo",
        "mínimo",
        "hasta",
        "dentro de",
        "inferior a",
        "superior a",
        "mayor a",
        "mayor que",
        "menor a",
        "menor que",
        "por debajo de",
        "por debajo del",
        "por encima de",
        "por encima del",
        "≤",
        "≥",
        "<=",
        ">=",
        "<",
        ">"
      ],
      "comparatorsAfter": [
        "o menos",
        "o más",
        "o inferior",
        "o superior",
        "como máximo",
        "como mínimo",
        "a lo sumo",
        "como mucho"
      ],
      "determiners": [
        "el",
        "la",
        "los",
        "las",
        "un",
        "una",
        "unos",
        "unas",
        "su",
        "sus",
        "este",
        "esta",
        "estos",
        "estas",
        "ese",
        "esa",
        "esos",
        "esas",
        "cada",
        "otro",
        "otra",
        "otros",
        "otras",
        "todo",
        "toda",
        "todos",
        "todas"
      ],
      "preverbs": [
        "ella",
        "ellos",
        "ellas",
        "lo",
        "le",
        "les",
        "se",
        "me",
        "te",
        "nos",
        "ya",
        "también",
        "además",
        "luego",
        "después",
        "solo",
        "sólo",
        "siempre",
        "aún",
        "todavía"
      ],
      "relativeWords": [
        "que",
        "quien",
        "quienes",
        "donde",
        "cuando",
        "cual",
        "cuales",
        "cuyo",
        "cuya",
        "cuyos",
        "cuyas"
      ],
      "conjunctions": [
        "y",
        "e"
      ],
      "emptyMarkers": [
        "nada",
        "nada más",
        "nada por ahora",
        "ninguno",
        "ninguna",
        "no aplica",
        "n/a",
        "sin exclusiones",
        "no hay exclusiones"
      ],
      "fileColumns": [
        "archivo",
        "archivos",
        "fichero",
        "ficheros",
        "ruta",
        "rutas",
        "carpeta",
        "carpetas"
      ],
      "units": {
        "ms": {
          "dimension": "time",
          "factor": 0.001
        },
        "milisegundo": {
          "dimension": "time",
          "factor": 0.001
        },
        "milisegundos": {
          "dimension": "time",
          "factor": 0.001
        },
        "s": {
          "dimension": "time",
          "factor": 1
        },
        "seg": {
          "dimension": "time",
          "factor": 1
        },
        "segundo": {
          "dimension": "time",
          "factor": 1
        },
        "segundos": {
          "dimension": "time",
          "factor": 1
        },
        "min": {
          "dimension": "time",
          "factor": 60
        },
        "minuto": {
          "dimension": "time",
          "factor": 60
        },
        "minutos": {
          "dimension": "time",
          "factor": 60
        },
        "h": {
          "dimension": "time",
          "factor": 3600
        },
        "hora": {
          "dimension": "time",
          "factor": 3600
        },
        "horas": {
          "dimension": "time",
          "factor": 3600
        },
        "día": {
          "dimension": "time",
          "factor": 86400
        },
        "días": {
          "dimension": "time",
          "factor": 86400
        },
        "semana": {
          "dimension": "time",
          "factor": 604800
        },
        "semanas": {
          "dimension": "time",
          "factor": 604800
        },
        "mes": {
          "dimension": "time",
          "factor": 2592000
        },
        "meses": {
          "dimension": "time",
          "factor": 2592000
        },
        "año": {
          "dimension": "time",
          "factor": 31536000
        },
        "años": {
          "dimension": "time",
          "factor": 31536000
        },
        "byte": {
          "dimension": "data",
          "factor": 1
        },
        "bytes": {
          "dimension": "data",
          "factor": 1
        },
        "kb": {
          "dimension": "data",
          "factor": 1000
        },
        "kib": {
          "dimension": "data",
          "factor": 1024
        },
        "mb": {
          "dimension": "data",
          "factor": 1000000
        },
        "mib": {
          "dimension": "data",
          "factor": 1048576
        },
        "gb": {
          "dimension": "data",
          "factor": 1000000000
        },
        "gib": {
          "dimension": "data",
          "factor": 1073741824
        },
        "tb": {
          "dimension": "data",
          "factor": 1000000000000
        },
        "%": {
          "dimension": "percent",
          "factor": 1
        },
        "porciento": {
          "dimension": "percent",
          "factor": 1
        },
        "hz": {
          "dimension": "frequency",
          "factor": 1
        },
        "khz": {
          "dimension": "frequency",
          "factor": 1000
        },
        "mhz": {
          "dimension": "frequency",
          "factor": 1000000
        },
        "ghz": {
          "dimension": "frequency",
          "factor": 1000000000
        },
        "fps": {
          "dimension": "fps",
          "factor": 1
        },
        "px": {
          "dimension": "px",
          "factor": 1
        },
        "mm": {
          "dimension": "length",
          "factor": 0.001
        },
        "cm": {
          "dimension": "length",
          "factor": 0.01
        },
        "km": {
          "dimension": "length",
          "factor": 1000
        },
        "usd": {
          "dimension": "usd",
          "factor": 1
        },
        "dólares": {
          "dimension": "usd",
          "factor": 1
        },
        "cop": {
          "dimension": "cop",
          "factor": 1
        },
        "pesos": {
          "dimension": "cop",
          "factor": 1
        },
        "eur": {
          "dimension": "eur",
          "factor": 1
        },
        "euros": {
          "dimension": "eur",
          "factor": 1
        }
      },
      "sections": {
        "userScenarios": [
          "Escenarios de usuario y pruebas",
          "Escenarios de usuario",
          "User Scenarios & Testing",
          "User Scenarios and Testing"
        ],
        "stories": [
          "Historias de usuario",
          "Historia de usuario",
          "Historias",
          "Historia",
          "User Stories",
          "User Story"
        ],
        "edgeCases": [
          "Casos límite",
          "Casos borde",
          "Casos extremos",
          "Edge Cases"
        ],
        "requirements": [
          "Requisitos",
          "Requerimientos",
          "Requirements"
        ],
        "functionalRequirements": [
          "Requisitos funcionales",
          "Requerimientos funcionales",
          "Functional Requirements"
        ],
        "nonFunctionalRequirements": [
          "Requisitos no funcionales",
          "Requerimientos no funcionales",
          "Non-Functional Requirements",
          "Nonfunctional Requirements"
        ],
        "keyEntities": [
          "Entidades clave",
          "Key Entities"
        ],
        "successCriteria": [
          "Criterios de éxito",
          "Resultados medibles",
          "Success Criteria",
          "Measurable Outcomes"
        ],
        "acceptanceCriteria": [
          "Criterios de aceptación",
          "Escenarios de aceptación",
          "Acceptance Criteria",
          "Acceptance Scenarios"
        ],
        "criteria": [
          "Criterios",
          "Criteria"
        ],
        "outOfScope": [
          "No incluye",
          "Fuera de alcance",
          "Fuera del alcance",
          "Excluye",
          "Out of Scope",
          "Does not include",
          "Not included",
          "Excludes",
          "Non-goals"
        ],
        "inScope": [
          "Incluye",
          "Alcance",
          "Dentro del alcance",
          "Includes",
          "In Scope",
          "Scope"
        ],
        "problem": [
          "Problema",
          "El problema",
          "Problem",
          "Problem statement"
        ],
        "questions": [
          "Preguntas abiertas",
          "Preguntas al autor",
          "Preguntas",
          "Open Questions",
          "Questions"
        ],
        "assumptions": [
          "Supuestos",
          "Assumptions"
        ],
        "whatItDoes": [
          "Qué hace",
          "Qué resuelve",
          "What it does"
        ],
        "glossary": [
          "Glosario",
          "Definiciones",
          "Terminología",
          "Términos",
          "Vocabulario",
          "Glossary",
          "Definitions",
          "Terminology",
          "Terms"
        ],
        "acronyms": [
          "Acrónimos",
          "Siglas",
          "Abreviaturas",
          "Acrónimos y siglas",
          "Acronyms",
          "Abbreviations"
        ]
      }
    },
    "en": {
      "vague": [
        "fast",
        "quick",
        "quickly",
        "rapid",
        "rapidly",
        "efficient",
        "efficiently",
        "adequate",
        "adequately",
        "sufficient",
        "sufficiently",
        "reasonable",
        "reasonably",
        "timely",
        "robust",
        "flexible",
        "scalable",
        "approximately",
        "roughly",
        "usually",
        "normally",
        "generally",
        "typically",
        "as soon as possible",
        "asap",
        "high performance",
        "good performance",
        "highly available",
        "high availability",
        "low cost"
      ],
      "subjective": [
        "easy to use",
        "easy",
        "easily",
        "user[- ]friendly",
        "intuitive",
        "intuitively",
        "friendly",
        "nice",
        "attractive",
        "elegant",
        "beautiful",
        "simple",
        "seamless",
        "seamlessly",
        "smooth",
        "smoothly",
        "pleasant"
      ],
      "loopholes": [
        "if possible",
        "where possible",
        "when possible",
        "as far as possible",
        "to the extent possible",
        "as appropriate",
        "where appropriate",
        "if appropriate",
        "if necessary",
        "when necessary",
        "as needed",
        "as required",
        "where applicable",
        "if applicable"
      ],
      "superlatives": [
        "best",
        "optimal",
        "optimally",
        "optimum",
        "perfect",
        "perfectly",
        "ideal",
        "ideally",
        "world[- ]class",
        "state[- ]of[- ]the[- ]art",
        "best[- ]in[- ]class"
      ],
      "openEnded": [
        "etc\\.?",
        "and so on",
        "and so forth",
        "among others",
        "and others",
        "and the like",
        "or similar"
      ],
      "andOr": [
        "and/or",
        "or/and"
      ],
      "vagueQuantifiers": [
        "several",
        "some",
        "(?<!how )many",
        "few",
        "various",
        "numerous",
        "a lot of",
        "lots of",
        "certain"
      ],
      "negations": [
        "not",
        "no",
        "never",
        "cannot",
        "can't",
        "don't",
        "doesn't",
        "won't",
        "mustn't",
        "shouldn't",
        "isn't",
        "aren't",
        "shan't",
        "none",
        "neither",
        "nor"
      ],
      "modals": [
        "must",
        "shall",
        "should",
        "may",
        "might",
        "can",
        "could",
        "will",
        "would",
        "need",
        "needs",
        "allow",
        "allows",
        "able"
      ],
      "stopwords": [
        "the",
        "a",
        "an",
        "of",
        "to",
        "in",
        "on",
        "at",
        "for",
        "with",
        "by",
        "from",
        "and",
        "or",
        "as",
        "is",
        "are",
        "be",
        "been",
        "being",
        "it",
        "its",
        "that",
        "this",
        "these",
        "those",
        "which",
        "who",
        "when",
        "where",
        "than",
        "then",
        "there",
        "their",
        "they",
        "also",
        "only",
        "always",
        "each",
        "every",
        "all",
        "any",
        "other",
        "same",
        "into",
        "over",
        "under",
        "via",
        "per",
        "so",
        "such",
        "system"
      ],
      "knownAcronyms": [
        "API",
        "URL",
        "URI",
        "HTTP",
        "HTTPS",
        "HTML",
        "CSS",
        "JSON",
        "XML",
        "YAML",
        "CSV",
        "PDF",
        "SQL",
        "ID",
        "UI",
        "UX",
        "OK",
        "CPU",
        "GPU",
        "RAM",
        "UTF",
        "ASCII",
        "ISO",
        "IEEE",
        "RFC",
        "USD",
        "EUR",
        "COP",
        "MIT",
        "PR",
        "CI",
        "SDK",
        "CLI",
        "IDE",
        "USB",
        "SVG",
        "PNG",
        "JPG",
        "JPEG",
        "GIF",
        "EE",
        "UU",
        "README",
        "LICENSE",
        "CHANGELOG",
        "MAJOR",
        "MINOR",
        "PATCH",
        "AI",
        "US",
        "UK",
        "EU"
      ],
      "dimensionWords": [
        "time",
        "duration",
        "latency",
        "timeout",
        "wait",
        "expiry",
        "expiration",
        "expire",
        "expires",
        "deadline",
        "interval",
        "frequency",
        "period",
        "retention",
        "size",
        "weight",
        "memory",
        "storage",
        "bandwidth",
        "speed",
        "capacity",
        "length",
        "distance",
        "height",
        "width",
        "resolution",
        "ttl",
        "window",
        "delay"
      ],
      "labelWords": [
        "percentile",
        "version",
        "v",
        "step",
        "level",
        "phase",
        "wave",
        "section",
        "line",
        "page",
        "chapter",
        "article",
        "module",
        "number",
        "no",
        "item",
        "point",
        "figure",
        "table",
        "appendix",
        "annex",
        "seed",
        "story",
        "priority",
        "release",
        "sprint",
        "iteration",
        "round",
        "law",
        "iso",
        "rfc",
        "node",
        "python",
        "top",
        "k",
        "spec"
      ],
      "pendingMarkers": [
        "TBD",
        "TODO",
        "FIXME",
        "TBC",
        "to be defined",
        "to be determined",
        "to be confirmed"
      ],
      "clarificationMarkers": [
        "NEEDS CLARIFICATION",
        "CLARIFY"
      ],
      "defaultMarkers": [
        "default",
        "by default",
        "defaults to"
      ],
      "resultVerbs": [
        "shows",
        "displays",
        "returns",
        "receives",
        "receive",
        "sees",
        "see",
        "hears",
        "saves",
        "stores",
        "sends",
        "records",
        "logs",
        "creates",
        "deletes",
        "removes",
        "opens",
        "closes",
        "rejects",
        "accepts",
        "marks",
        "redirects",
        "loads",
        "downloads",
        "exports",
        "validates",
        "blocks",
        "notifies",
        "announces",
        "renders",
        "appears",
        "appear",
        "disappears",
        "fails",
        "passes",
        "finishes",
        "completes",
        "contains",
        "contain",
        "includes",
        "include",
        "keeps",
        "updates",
        "publishes",
        "starts",
        "stops",
        "resumes",
        "writes",
        "reads",
        "asks",
        "charges",
        "generates",
        "produces",
        "reaches",
        "finds",
        "offers",
        "emits",
        "reports",
        "prints",
        "hides",
        "highlights",
        "enables",
        "disables",
        "retries",
        "restores",
        "responds",
        "replies",
        "explains",
        "confirms",
        "replaces",
        "adds",
        "gets",
        "get",
        "gives",
        "becomes",
        "become",
        "remains",
        "remain",
        "stays",
        "stay",
        "takes",
        "goes",
        "moves",
        "changes",
        "lists",
        "skips",
        "says",
        "tells",
        "links",
        "uses",
        "indicates",
        "suggests",
        "refuses",
        "treats",
        "is",
        "are",
        "has",
        "does"
      ],
      "comparatorsBefore": [
        "at least",
        "at most",
        "no more than",
        "no less than",
        "no fewer than",
        "less than",
        "fewer than",
        "more than",
        "greater than",
        "up to",
        "within",
        "under",
        "below",
        "above",
        "a maximum of",
        "a minimum of",
        "maximum of",
        "minimum of",
        "≤",
        "≥",
        "<=",
        ">=",
        "<",
        ">"
      ],
      "comparatorsAfter": [
        "or less",
        "or fewer",
        "or more",
        "or lower",
        "or higher",
        "or below",
        "or above",
        "at most",
        "at least",
        "at the most"
      ],
      "determiners": [
        "the",
        "a",
        "an",
        "its",
        "their",
        "his",
        "her",
        "this",
        "that",
        "these",
        "those",
        "each",
        "every",
        "another",
        "other",
        "all"
      ],
      "preverbs": [
        "it",
        "they",
        "he",
        "she",
        "also",
        "then",
        "still",
        "only",
        "always",
        "immediately",
        "automatically",
        "again",
        "now"
      ],
      "relativeWords": [
        "which",
        "who",
        "whom",
        "whose",
        "where",
        "when",
        "that"
      ],
      "conjunctions": [
        "and"
      ],
      "emptyMarkers": [
        "none",
        "nothing",
        "nothing else",
        "nothing for now",
        "n/a",
        "not applicable",
        "no exclusions",
        "there are no exclusions"
      ],
      "fileColumns": [
        "file",
        "files",
        "path",
        "paths",
        "folder",
        "folders"
      ],
      "units": {
        "ms": {
          "dimension": "time",
          "factor": 0.001
        },
        "msec": {
          "dimension": "time",
          "factor": 0.001
        },
        "millisecond": {
          "dimension": "time",
          "factor": 0.001
        },
        "milliseconds": {
          "dimension": "time",
          "factor": 0.001
        },
        "s": {
          "dimension": "time",
          "factor": 1
        },
        "sec": {
          "dimension": "time",
          "factor": 1
        },
        "secs": {
          "dimension": "time",
          "factor": 1
        },
        "second": {
          "dimension": "time",
          "factor": 1
        },
        "seconds": {
          "dimension": "time",
          "factor": 1
        },
        "min": {
          "dimension": "time",
          "factor": 60
        },
        "mins": {
          "dimension": "time",
          "factor": 60
        },
        "minute": {
          "dimension": "time",
          "factor": 60
        },
        "minutes": {
          "dimension": "time",
          "factor": 60
        },
        "h": {
          "dimension": "time",
          "factor": 3600
        },
        "hr": {
          "dimension": "time",
          "factor": 3600
        },
        "hrs": {
          "dimension": "time",
          "factor": 3600
        },
        "hour": {
          "dimension": "time",
          "factor": 3600
        },
        "hours": {
          "dimension": "time",
          "factor": 3600
        },
        "day": {
          "dimension": "time",
          "factor": 86400
        },
        "days": {
          "dimension": "time",
          "factor": 86400
        },
        "week": {
          "dimension": "time",
          "factor": 604800
        },
        "weeks": {
          "dimension": "time",
          "factor": 604800
        },
        "month": {
          "dimension": "time",
          "factor": 2592000
        },
        "months": {
          "dimension": "time",
          "factor": 2592000
        },
        "year": {
          "dimension": "time",
          "factor": 31536000
        },
        "years": {
          "dimension": "time",
          "factor": 31536000
        },
        "byte": {
          "dimension": "data",
          "factor": 1
        },
        "bytes": {
          "dimension": "data",
          "factor": 1
        },
        "kb": {
          "dimension": "data",
          "factor": 1000
        },
        "kib": {
          "dimension": "data",
          "factor": 1024
        },
        "mb": {
          "dimension": "data",
          "factor": 1000000
        },
        "mib": {
          "dimension": "data",
          "factor": 1048576
        },
        "gb": {
          "dimension": "data",
          "factor": 1000000000
        },
        "gib": {
          "dimension": "data",
          "factor": 1073741824
        },
        "tb": {
          "dimension": "data",
          "factor": 1000000000000
        },
        "%": {
          "dimension": "percent",
          "factor": 1
        },
        "percent": {
          "dimension": "percent",
          "factor": 1
        },
        "hz": {
          "dimension": "frequency",
          "factor": 1
        },
        "khz": {
          "dimension": "frequency",
          "factor": 1000
        },
        "mhz": {
          "dimension": "frequency",
          "factor": 1000000
        },
        "ghz": {
          "dimension": "frequency",
          "factor": 1000000000
        },
        "fps": {
          "dimension": "fps",
          "factor": 1
        },
        "px": {
          "dimension": "px",
          "factor": 1
        },
        "mm": {
          "dimension": "length",
          "factor": 0.001
        },
        "cm": {
          "dimension": "length",
          "factor": 0.01
        },
        "km": {
          "dimension": "length",
          "factor": 1000
        },
        "usd": {
          "dimension": "usd",
          "factor": 1
        },
        "dollars": {
          "dimension": "usd",
          "factor": 1
        },
        "cop": {
          "dimension": "cop",
          "factor": 1
        },
        "eur": {
          "dimension": "eur",
          "factor": 1
        },
        "euros": {
          "dimension": "eur",
          "factor": 1
        }
      },
      "sections": {
        "userScenarios": [
          "Escenarios de usuario y pruebas",
          "Escenarios de usuario",
          "User Scenarios & Testing",
          "User Scenarios and Testing"
        ],
        "stories": [
          "Historias de usuario",
          "Historia de usuario",
          "Historias",
          "Historia",
          "User Stories",
          "User Story"
        ],
        "edgeCases": [
          "Casos límite",
          "Casos borde",
          "Casos extremos",
          "Edge Cases"
        ],
        "requirements": [
          "Requisitos",
          "Requerimientos",
          "Requirements"
        ],
        "functionalRequirements": [
          "Requisitos funcionales",
          "Requerimientos funcionales",
          "Functional Requirements"
        ],
        "nonFunctionalRequirements": [
          "Requisitos no funcionales",
          "Requerimientos no funcionales",
          "Non-Functional Requirements",
          "Nonfunctional Requirements"
        ],
        "keyEntities": [
          "Entidades clave",
          "Key Entities"
        ],
        "successCriteria": [
          "Criterios de éxito",
          "Resultados medibles",
          "Success Criteria",
          "Measurable Outcomes"
        ],
        "acceptanceCriteria": [
          "Criterios de aceptación",
          "Escenarios de aceptación",
          "Acceptance Criteria",
          "Acceptance Scenarios"
        ],
        "criteria": [
          "Criterios",
          "Criteria"
        ],
        "outOfScope": [
          "No incluye",
          "Fuera de alcance",
          "Fuera del alcance",
          "Excluye",
          "Out of Scope",
          "Does not include",
          "Not included",
          "Excludes",
          "Non-goals"
        ],
        "inScope": [
          "Incluye",
          "Alcance",
          "Dentro del alcance",
          "Includes",
          "In Scope",
          "Scope"
        ],
        "problem": [
          "Problema",
          "El problema",
          "Problem",
          "Problem statement"
        ],
        "questions": [
          "Preguntas abiertas",
          "Preguntas al autor",
          "Preguntas",
          "Open Questions",
          "Questions"
        ],
        "assumptions": [
          "Supuestos",
          "Assumptions"
        ],
        "whatItDoes": [
          "Qué hace",
          "Qué resuelve",
          "What it does"
        ],
        "glossary": [
          "Glosario",
          "Definiciones",
          "Terminología",
          "Términos",
          "Vocabulario",
          "Glossary",
          "Definitions",
          "Terminology",
          "Terms"
        ],
        "acronyms": [
          "Acrónimos",
          "Siglas",
          "Abreviaturas",
          "Acrónimos y siglas",
          "Acronyms",
          "Abbreviations"
        ]
      }
    }
  }
}

export const DEFAULT_RULES: RuleSet = ruleSetFromData(RAW)
