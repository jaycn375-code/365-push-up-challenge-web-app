import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../..', import.meta.url))

// Nur gegen das lokale Supabase: Die Suite leert Nutzer und verstellt die Serverzeit.
export default defineConfig({
  root,
  resolve: { alias: { '@': `${root}/src` } },
  test: {
    include: ['tests/backend/**/*.test.ts'],
    globalSetup: ['tests/backend/global-setup.ts'],
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
})
