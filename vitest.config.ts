import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const src = (path: string) => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig({
  resolve: {
    alias: [
      { find: /^cotejo-core$/, replacement: src('./packages/core/src/index.ts') },
      { find: /^cotejo-semantic$/, replacement: src('./packages/semantic/src/index.ts') },
      { find: /^cotejo-trace$/, replacement: src('./packages/trace/src/index.ts') },
      { find: /^cotejo$/, replacement: src('./packages/cli/src/index.ts') },
    ],
  },
  test: {
    include: ['packages/*/test/**/*.test.ts', 'action/test/**/*.test.ts', 'bench/test/**/*.test.ts'],
    testTimeout: 120_000,
    hookTimeout: 120_000,
    pool: 'forks',
  },
})
