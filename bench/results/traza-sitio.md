# «Posiblemente implementado» contra el sitio (Cotejo 0.1.0)

Sitio en el commit 23efe75, carpetas app, components, lib, content (el alcance del spike de la 014): 958 archivos. Imanes: content/account.ts, content/ailab/agent.ts, content/ailab/catalog.ts, content/ailab/plugin-example/index.ts, content/ailab/plugin-example/sources.json, content/ailab/route/core.ts, content/ailab/showcases/despacho.ts, content/engineering/history.json, content/i18n/en/ailab.json, content/i18n/en/engineering.json, content/i18n/es/ailab.json, content/i18n/es/engineering.json, content/i18n/es/experience.json, content/i18n/es/route.json, content/mini-cherced/background.md, content/mini-cherced/borradores/chatgpt-2026-11-14.md, content/mini-cherced/identity.ts, content/mini-cherced/personalidad.md, content/pitches.ts, content/posts/post4/en.mdx, content/posts/post4/es.mdx, content/posts/post5/en.mdx, content/posts/post5/es.mdx, content/posts/post6/en.mdx, content/posts/post6/es.mdx, content/posts/post7/en.mdx, content/posts/post7/es.mdx, content/projects.ts, content/site.ts, content/synergos-architecture.ts, content/synergos-showcase.ts, content/types.ts.

| Variante | Acierto en los 5 primeros (existen) | No existen y no se afirma nada | Existen y se afirma | Tiempo de 20 consultas |
|---|---|---|---|---|
| bm25 sin puente | 4/10 | 9/10 | 3/10 | 39 ms |
| bm25 con léxico genérico | 9/10 | 9/10 | 6/10 | 59 ms |
| bm25 con léxico y glosario de la spec | 9/10 | 9/10 | 6/10 | 75 ms |
