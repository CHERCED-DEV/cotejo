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

## Origin and credit

Cotejo turns into a product the research and measurement of proposal 014 of the
[CHERCED-WORLD](https://github.com/CHERCED-DEV/CHERCED-WORLD) portfolio, by Camilo Hernandez (November 12, 2026):

- [proposal](https://github.com/CHERCED-DEV/CHERCED-WORLD/blob/main/specs/014-gestor-de-specs/propuesta.md);
- [research](https://github.com/CHERCED-DEV/CHERCED-WORLD/blob/main/specs/014-gestor-de-specs/investigacion.md);
- [measurement](https://github.com/CHERCED-DEV/CHERCED-WORLD/tree/main/specs/014-gestor-de-specs/medicion).

The synthetic corpus generator and the measurement script come from that measurement.

## License

[MIT](./LICENSE).
