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

Status: under construction. The repository is still local and has no public releases.

## The core: `cotejo-core`

Pure, synchronous and deterministic: no network, no file system, no models and no dependencies. It runs the same in
Node 20+ and in a Web Worker. Text goes in, a report comes out.

```ts
import { analyze, reportHash, toSarif, toMarkdown, compactSummary } from 'cotejo-core'

const report = analyze({ text, path: 'spec.md', profile: 'breve' })
report.findings
reportHash(report)
toSarif(report, { max: 1000 })
toMarkdown(report, 'en')
compactSummary(report, 'en')
```

- **Profiles:** `speckit`, `cherced` and `breve`. Without a profile, Cotejo tries to recognize it; if it does not
  recognize the template, `profile` is `null` and the structure rules do not apply.
- **Reproducible:** the same input and rules give the same `reportHash`, which excludes `timingsMs`.
- **Baseline:** `analyze(input, { baseline: [fingerprints] })` hides findings already accepted or dismissed.
- **Rules as data:** they live in `rules/` as Vale-style YAML and reach the core already loaded (`DEFAULT_RULES`).

## Origin and credit

Cotejo turns into a product the research and measurement of proposal 014 of the
[CHERCED-WORLD](https://github.com/CHERCED-DEV/CHERCED-WORLD) portfolio, by Camilo Hernandez (November 12, 2026):

- [proposal](https://github.com/CHERCED-DEV/CHERCED-WORLD/blob/main/specs/014-gestor-de-specs/propuesta.md);
- [research](https://github.com/CHERCED-DEV/CHERCED-WORLD/blob/main/specs/014-gestor-de-specs/investigacion.md);
- [measurement](https://github.com/CHERCED-DEV/CHERCED-WORLD/tree/main/specs/014-gestor-de-specs/medicion).

The synthetic corpus generator and the measurement script come from that measurement.

## License

[MIT](./LICENSE).
