import { defineConfig } from 'vitest/config'

// Testes de integração contra Postgres real. Nunca usa o DATABASE_URL do .env:
// a URL vem de DATABASE_URL_TEST e precisa ser local e de um banco *_test.
const testUrl =
  process.env.DATABASE_URL_TEST ?? 'postgresql://turismo:turismo123@127.0.0.1:5432/turismo_test'

const { hostname, pathname } = new URL(testUrl)
if (!['127.0.0.1', 'localhost'].includes(hostname) || !pathname.endsWith('_test')) {
  throw new Error(
    `DATABASE_URL_TEST precisa apontar para um banco local terminado em _test (recebido: ${hostname}${pathname})`,
  )
}

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.itest.ts'],
    fileParallelism: false,
    globalSetup: ['./vitest.integration.setup.ts'],
    env: { DATABASE_URL: testUrl },
    // Fora de produção o Prisma loga cada query (src/database.ts); aqui é só ruído
    onConsoleLog: (log) => (log.startsWith('prisma:query') ? false : undefined),
  },
})
