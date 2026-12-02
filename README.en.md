# Cotejo

[Español](./README.md)

A local, deterministic spec reviewer. It checks a spec against itself and against the code, without spending LLM
tokens, and finds five kinds of defects:

- contradictions;
- duplicates;
- ambiguity;
- broken references;
- requirements the product probably already has.

Every finding carries its evidence (file, line, id and original fragment), a broken-down score, why it is a problem
and how to refute it.

**Status:** version 0.3.0. Each release carries the `cotejo-core`, `cotejo-semantic` and `cotejo-trace` tarballs,
which install by URL. There is no npm package, so the CLI, the Action and the MCP server run from this repository.

## What it checks

The deterministic layer (C1) runs with no network and no models, in under a second for 10,000 lines. Layers C2 to C4
are optional.

| Layer | Family | What it checks |
|---|---|---|
| C1 | Structure | Required sections per profile (`speckit`, `cherced`, `breve`), empty sections, `[NEEDS CLARIFICATION]`, `TBD` and `TODO` |
| C1 | IDs | Repeated IDs, inconsistent width, requirements without criteria and criteria without requirements |
| C1 | References | Cited IDs that do not exist, broken anchors and, in the CLI, links to files that do not exist |
| C1 | Glossary | Undefined acronyms, defined but unused terms and acronyms, variants of the same term |
| C1 | Numbers | Numbers without a unit next to dimensioned quantities, the same value with different units |
| C1 | Language | Vague, subjective, loophole, superlative and open-ended wording, "and/or" and quantities without a number, in Spanish and English |
| C1 | Duplicates | Exact by normalized text and near-exact by 5-character shingles with Jaccard of 0.9 or more |
| C1 | Value conflict | The same sentence with numbers masked (and units normalized) and a different value |
| C1 | Opposite polarity | The same content words, one negated and one not |
| C1 | Coverage (`breve`) | Criteria that cover no requirement or a missing one, and requirements without criteria |
| C1 | Craft (under Structure) | Implementation details inside the spec, an out-of-scope section that is missing, empty or only filler, and criteria that join two checks |
| C2 + C3 | Semantics | Embeddings propose candidates and a small NLI model ranks them. A list to review, never a verdict |
| C4 | Traceability | "Possibly implemented": BM25 over the repository with a Spanish-to-English glossary bridge. It never says "already exists" |

## Usage

Until there is an npm package, the CLI runs from this repository:

```bash
npm ci
npm run build
node packages/cli/dist/bin.js analyze specs/my-spec.md --output summary
```

Once published it would be `npx cotejo analyze …`. The commands:

```bash
cotejo analyze <spec.md...> [--output json|sarif|markdown|summary] [--profile speckit|cherced|breve] [--lang es|en]
               [--repo <dir>] [--index <index.json>] [--rules <dir>] [--baseline <file>]
               [--root <dir>] [--out <file>] [--max 1000] [--fail-on error|warning|note|never]
cotejo index --repo <dir> --out <index.json> [--include app,lib] [--exclude "**/private/**"] [--magnets content/data.ts]
cotejo baseline create <spec.md> | accept <spec.md> <fingerprint|CT-n> | dismiss <spec.md> <fingerprint|CT-n> | list
```

- **Spanish names:** `analizar`, `indexar`, `linea-base`, `--salida`, `--perfil`, `--idioma`, `--reglas`,
  `--linea-base`, `--raiz`, `--archivo` and `--falla-con`.
- **Outputs:** JSON is the source of truth, with a versioned schema. SARIF 2.1.0 carries the 1,000 most severe results
  and says how many were left out. The compact summary is for agents: one finding per line with the minimal quote.
- **Exit code:** 1 if there are findings at the `--fail-on` severity (default `error`), 2 if the call is wrong or asks
  for something outside the root, 0 otherwise.
- **Baseline:** `.cotejo-baseline.json` in the analyzed repository stores accepted or dismissed fingerprints, with who,
  when and why. Later runs only show what is new.
- **Security:** the CLI, the Action and the MCP server only read, reject paths outside the root folder (symbolic links
  included), never run anything from the analyzed repository (the index walks the disk and honors `.gitignore` without
  calling git) and do not use the network.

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

It reviews only the specs that change in the PR, uploads the SARIF to code scanning and GitHub annotates the lines. In
a fork without code scanning permission it keeps the SARIF and the Markdown as an artifact and the summary in the log.
Pin a tag (`@v0.3.0`) or a SHA instead of `main`.

### Agents: Claude Code skill and MCP server

- [`skill/SKILL.md`](./skill/SKILL.md) runs the CLI, reads the compact summary and opens only the cited lines.
- `cotejo-mcp` is a local stdio MCP server with two read-only tools, `cotejo_analizar` and `cotejo_resumen`, over a
  declared root folder:

```json
{ "mcpServers": { "cotejo": { "command": "node", "args": ["<cotejo>/packages/mcp/dist/bin.js", "--raiz", "<repo>"] } } }
```

## The core: `cotejo-core`

Pure, synchronous and deterministic: no network, no file system, no models and no dependencies. It runs the same in
Node 20+ and in a Web Worker (`npm run check:worker` loads it in a context with no Node or DOM APIs). Text goes in, a
report comes out.

```ts
import { analyze, reportHash, toSarif, toMarkdown, compactSummary } from 'cotejo-core'

const report = analyze({ text, path: 'spec.md', profile: 'breve' })
report.findings
reportHash(report)
toSarif(report, { max: 1000 })
toMarkdown(report, 'en')
compactSummary(report, 'en')
```

- **Contract:** the one in the "Núcleo" section of spec 047's plan, with one change since 0.2.0: each model in
  `reproducibility.models` carries `id`, `sha256` and `revision`, and the last two may be `null` (see "C2 and C3
  layers"). It also exports what the layers and the CLI use (`ingest`, `makeFinding`, `mergeFindings`,
  `fileLinkFindings`, `extendRuleSet`). Version 0.3.0 only adds: new dictionary lists, `tables` and `codeBlocks` in the
  document model, `source` on each unit and `langVars` in `makeFinding`, for messages with per-language variables.
- **Reproducible:** the same input and rules give the same `reportHash`, which excludes `timingsMs`. Scores are rounded
  to three decimals.
- **Profiles:** `speckit`, `cherced` and `breve`. Without a profile, Cotejo tries to recognize it; if it does not
  recognize the template, `profile` is `null` and the structure rules do not apply.
- **Score:** 1.0 when the finding is a fact (an ID does not exist) and a fixed weight when it is a signal (a vague term
  is worth 0.7; a value conflict, 0.95). The weights live in the rules.
- **Install without npm:** each release carries `cotejo-core-<version>.tgz` and its `SHA256SUMS`. It installs by URL,
  with its hash in the lockfile:
  `npm install https://github.com/CHERCED-DEV/cotejo/releases/download/v0.3.0/cotejo-core-0.3.0.tgz`. Locally it comes
  from `npm run pack:release`, in `dist-release/`.

### The `breve` profile

The format of the short generated specs (spec 046):

```markdown
# Title

## Problem
## Includes
## Does not include

## Requirements
- **R-1**: …

## Criteria
- **C-1** (covers R-1): Given …, when …, then …

## Questions
- **Q-1**: …? Default: …
```

## Rules as data

Rules and dictionaries live in [`rules/`](./rules) as YAML in the style of Vale rules: one rule per file in
`rules/cotejo/`, with its family, level, weight and messages in Spanish and English, and the dictionaries in
`rules/dictionaries/{es,en}.yml`. The core receives them already loaded (`DEFAULT_RULES`). A team adds its own without
touching code:

```bash
cotejo analyze spec.md --rules my-rules/
```

`my-rules/` can change a rule's level (`id: language.vague` with `level: error`) or add terms (`lang: en` with
`vague: [soon]`). After editing `rules/`, `npm run rules` regenerates `default-rules.ts`.

### Craft rules

Since 0.3.0, three rules check how the spec is written rather than what it asks for. All three belong to the
"Structure" family:

| Rule | Level | Profiles | Flags | Does not flag |
|---|---|---|---|---|
| `structure.implementation-detail` | `note` | `speckit`, `cherced`, `breve` | File paths with a line number (also in links), tables of files, shell blocks and commands in inline code | Paths without a line, times, versions, ports, code that is not shell, documents without a profile and closing sections such as "Cómo quedó" |
| `structure.excludes-required` | `warning` | `cherced`, `breve` | An out-of-scope section that is missing, empty or only says "None", "Nothing" or "N/A" | The `speckit` profile, whose template has no such section. In `breve`, the missing and empty cases keep their previous rules |
| `structure.compound-criterion` | `note` | All | Criteria with two different numeric targets ("2 s or less" and "below 1 %"), with two outcomes that each have a verb joined by "and", or scenarios with two chained actions | A load with its target ("5 s or less for 10,000 orders"), enumerations, compound subjects, text in parentheses and, by default, two outcomes of the same action in a scenario |

- **Vocabulary as data:** outcome verbs, comparators, determiners, filler and file column names live in the
  dictionaries; shell languages, commands, extensions and closing sections live in each rule's parameters.
- **Strict scenarios:** in BDD, several effects of one action are one behavior, so they are not flagged. To flag them,
  add a rule with `id: structure.compound-criterion` and `params: { scenarioResults: true }`.
- **Noise measured before release:** over the 49 CHERCED-WORLD specs, implementation details show up in 12 (20 notes),
  compound criteria in 14 (34 notes) and the out-of-scope rule in 24, all of them `cherced` specs written before the
  house required the section. Over the AI Lab demo sample, in Spanish and in English, they report nothing.

## C2 and C3 layers: models pinned by revision

`cotejo-semantic` neither downloads nor loads models: it works with the ones it receives already loaded.
`SEMANTIC_MODELS` pins each one by its revision, the Hugging Face commit, and by the int8 variant that gets loaded
(`dtype: 'q8'`, the `onnx/model_quantized.onnx` file):

| Layer | Model | Revision | Size |
|---|---|---|---|
| C2 | `Xenova/multilingual-e5-small` | `761b726dd34fb83930e26aab4e9ac3899aa1fa78` | 118 MB |
| C3 in Spanish | `Xenova/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7` | `0864ced79bf1ef851bfaf9dd9de0aa54d735d9d0` | 339 MB |
| C3 in English | `Xenova/nli-deberta-v3-xsmall` | `2a4f614a701367a02d51389039afc998faeda637` | 87 MB |

In the browser, the report states the revision, not the sha256. Transformers.js downloads the file and hands it to ONNX
Runtime, so the page never holds the model's bytes. Computing the sha256 would mean downloading it a second time, or
reading it back from the browser cache, which may be off, full or empty, and holding all of it in memory again to hash
it. So each model is loaded with its revision and the adapter records it:

```ts
const { embeddings } = SEMANTIC_MODELS
const extractor = await pipeline('feature-extraction', embeddings.id, { dtype: embeddings.dtype, revision: embeddings.revision })
const embedder = transformersEmbedder(extractor, embeddings.id, { revision: embeddings.revision })
```

- **What the report keeps:** `mergeFindings` stores the `id`, `sha256: null` and the `revision` in
  `reproducibility.models`, and the Markdown shows the revision instead of "unknown".
- **Why it is enough:** a Hugging Face commit does not change, and the LFS pointer of each large file stores its
  sha256. Whoever wants the hash reads it in the model's repo, at that revision, without downloading anything.
- **In the CLI:** `--models` points to files already downloaded, so the CLI does compute the sha256 and leaves
  `revision: null`, because it cannot know which commit they came from. To match the table, download them from that
  revision (`https://huggingface.co/<model>/resolve/<revision>/<file>`).

## Measurement

Everything is reproduced with `npm run bench`, `npm run bench:tokens` and `npm run bench:trace`. Results are in
[`bench/results/`](./bench/results).

**Conditions:** laptop with an Intel Core i5-10300H (4 cores, 8 threads), 32 GB of RAM, Windows 11 and Node 20.19.0, on
November 27, 2026. The machine may have been shared with other sessions, so wall-clock time is a pessimistic bound.

### Synthetic corpus, three seeds

Spec 014's generator ([`corpus/generar_corpus.py`](./corpus/generar_corpus.py)) runs with seeds 14, 41 and 47;
[`corpus/semillas.json`](./corpus/semillas.json) pins the fingerprints, and seed 14 reproduces spec 014's measurement
byte for byte. Each spec has about 10,000 lines and 2,170 requirements.

| Detector (C1) | Precision | Recall | F1 | TP / FP / FN (three seeds) |
|---|---|---|---|---|
| Repeated ID | 1.00 | 1.00 | 1.00 | 27 / 0 / 0 |
| Broken reference (ID or anchor) | 1.00 | 1.00 | 1.00 | 72 / 0 / 0 |
| Exact duplicate | 1.00 | 1.00 | 1.00 | 90 / 0 / 0 |
| Vague term (all language rules) | 1.00 | 1.00 | 1.00 | 174 / 0 / 0 |
| Undefined acronym | 1.00 | 1.00 | 1.00 | 40 / 0 / 0 |
| Unused glossary term | 1.00 | 1.00 | 1.00 | 6 / 0 / 0 |
| Value conflict | 1.00 | 1.00 | 1.00 | 60 / 0 / 0 |
| Opposite polarity | 1.00 | 1.00 | 1.00 | 57 / 0 / 0 |
| Near-exact by shingles, against paraphrases | 0.00 | 0.00 | — | 0 / 4 / 119 |

- **The 1.00 is optimistic.** The synthetic corpus shares its author with the rules: it shows that the mechanism works,
  not that real specs will get that precision.
- **Near-exact does not find paraphrases**, and should not: the corpus seeds no minimal-edit copies, and its 4 findings
  are "similar but different" ("the order" versus "the overdue order"). Paraphrases are C2 and C3 work.
- **What the truth does not label:** each spec also has about 480 groups of repeated criteria without an ID, reported
  as notes, and between 459 and 480 requirements that no criterion cites. They are not part of the metric.

| Seed | Lines | C1 cold | C1 warm (median) | CPU cold | Peak RSS | Same hash (5 runs and another process) |
|---|---|---|---|---|---|---|
| 14 | 9,991 | 745 ms | 653 ms | 1,407 ms | 333 MB | yes |
| 41 | 9,996 | 784 ms | 705 ms | 1,391 ms | 334 MB | yes |
| 47 | 10,019 | 997 ms | 733 ms | 1,626 ms | 336 MB | yes |

SC-4707's target for C1 is 1 s or less for 10,000 lines. Spec 014's spike measured 0.23 s of CPU with simpler rules and
no Markdown parser.

**Version 0.3.0, on a loaded machine.** The December 2, 2026 run (in [`bench/results/`](./bench/results)) was taken
with the CPU at 100 % from other sessions, so its times (1,968 to 2,737 ms cold) are not comparable with the table.
The per-detector metrics and the findings of the three seeds are the same as in 0.2.0. In the same batch, alternating
both versions over the three seeds, the medians were 1,431 to 1,926 ms with 0.2.0 and 1,291 to 1,766 ms with 0.3.0:
the three new rules cannot be told apart from the noise. It still needs a rerun on a quiet machine.

### Tokens the agent saves

With the same estimator on both sides (each word counts `ceil(length / 4)` tokens and each symbol, 1), the compact
summary of each 10,000-line spec is between 1.35 % and 1.40 % of the spec: about 5,000 tokens versus about 357,000.
SC-4712 asks for less than 5 %.

### "Possibly implemented" against the site

Twenty portfolio requirements (ten exist and ten do not, from spec 014's measurement) against 958 files in `app`,
`components`, `lib` and `content` of the CHERCED-WORLD repository, at commit `0cbf1b1`. CI pins that commit: the site
keeps growing and every new file moves the ranking, so measuring against its live branch would change the figure
without Cotejo changing.

| Variant | Existing ones in the top 5 | Missing ones with no claim |
|---|---|---|
| BM25 without a bridge | 4/10 | 9/10 |
| BM25 with the generic es→en lexicon | 9/10 | 9/10 |
| BM25 with the lexicon and the spec's glossary | 9/10 | 9/10 |

- The RSS feed comes first with `app/[lang]/feed.xml/`. SC-4706 asks for 8 out of 10.
- **It is an optimistic ceiling:** the lexicon and the glossary were written knowing the twenty queries, like the
  spike's bridge.
- The 20 queries take under 0.1 s once the index is built.

### Not measured yet

- **Hard corpus** (P-4705): the 60 requirement pairs written by the author, reported separately. Pending, no numbers.
- **PURE** (Ferrari, Spagnolo and Gnesi, RE 2017): downloaded at measurement time and not versioned. Pending, no
  numbers.
- **C2 and C3 with real models** (`multilingual-e5-small`, `mDeBERTa-v3-base-xnli` and `nli-deberta-v3-xsmall`): the
  code and its tests with doubles are in place; the models were not downloaded on this machine. The reference numbers
  are those of spec 014's spike.

## Changes

### 0.3.0

Three craft rules for specs, as data and in both languages (see "Craft rules"), and one fix:

- `structure.implementation-detail` (note): implementation details belong in the plan;
- `structure.excludes-required` (warning): the out-of-scope section is required and never empty in `cherced` and
  `breve`. In `cherced`, its absence is no longer reported as a recommended section;
- `structure.compound-criterion` (note): one criterion, one check;
- the parser no longer crashes on an empty list item, and a line starting with "28." inside an item continues its text
  instead of opening a list, as CommonMark requires.

The rule set moves to 1.1.0, so every report's `configHash` changes. The synthetic corpus metrics do not change.

### 0.2.0

Six fixes that came up while using 0.1.0 inside the portfolio, each with its regression test:

- in English, "how many" is a question and is no longer flagged as a vague quantity;
- "800 per query" is flagged as a number with no unit in English, as it is in Spanish;
- a table that repeats IDs already defined mentions them and does not define them again;
- when a pair is a value conflict, that finding wins and the near-duplicate one is not reported;
- `cotejo indexar` dates the index with the local day of whoever generates it, not with the UTC one;
- each model of the semantic layers is pinned by its revision, and the report states it instead of "unknown".

### 0.1.0

The first release: the deterministic core, the optional semantic layers, traceability, the CLI, the Action, the MCP
server and the skill.

## Development

```bash
npm ci
npm test
npm run lint
npm run typecheck
npm run bench
```

- npm workspaces monorepo: `cotejo-core`, `cotejo-semantic`, `cotejo-trace`, `cotejo` (CLI), `cotejo-mcp` and the
  Action.
- The corpus is generated with Python 3 (`npm run corpus`); the suite generates it when missing and checks its
  fingerprints.
- The test against the site runs when it finds that repository (`COTEJO_SITIO=<path>`); CI checks it out read-only.

## Origin and credit

Cotejo turns into a product the research and measurement of proposal 014 of the
[CHERCED-WORLD](https://github.com/CHERCED-DEV/CHERCED-WORLD) portfolio, by Camilo Hernandez (November 12, 2026):

- [proposal](https://github.com/CHERCED-DEV/CHERCED-WORLD/blob/main/specs/014-gestor-de-specs/propuesta.md);
- [research](https://github.com/CHERCED-DEV/CHERCED-WORLD/blob/main/specs/014-gestor-de-specs/investigacion.md);
- [measurement](https://github.com/CHERCED-DEV/CHERCED-WORLD/tree/main/specs/014-gestor-de-specs/medicion).

The synthetic corpus generator, the per-detector evaluation and the twenty traceability requirements come from that
measurement. The spike's lessons are in the code: word boundaries are Unicode, and value and polarity rules run on the
masked sentence, not on cosine-similar pairs.

## License

[MIT](./LICENSE).
