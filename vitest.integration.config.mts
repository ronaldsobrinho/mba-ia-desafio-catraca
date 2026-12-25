import { defineConfig } from 'vitest/config'

// Os testes de integração dividem o mesmo Postgres: um arquivo por vez.
export default defineConfig({
  test: { include: ['test/integration/**/*.test.ts'], fileParallelism: false },
})
