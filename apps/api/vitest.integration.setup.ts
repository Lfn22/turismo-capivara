import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { TestProject } from 'vitest/node'

// Diretório apps/api (onde estão este arquivo e o prisma.config.ts)
const apiDir = path.dirname(fileURLToPath(import.meta.url))

// Aplica as migrations no banco de teste antes da suíte. A URL vem do `test.env` do
// vitest.integration.config.ts e é passada explicitamente ao processo do Prisma, para
// que o dotenv do prisma.config.ts nunca a troque pela do .env.
export default function setup(project: TestProject) {
  const url = project.config.env.DATABASE_URL
  const { hostname, pathname } = new URL(url)
  if (!['127.0.0.1', 'localhost'].includes(hostname) || !pathname.endsWith('_test')) {
    throw new Error(`Banco de teste inválido: ${hostname}${pathname}`)
  }
  const prismaCli = createRequire(import.meta.url).resolve('prisma/build/index.js')
  try {
    execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
      cwd: apiDir,
      env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
      stdio: 'pipe',
    })
  } catch (err) {
    // Sem isto a falha (ex.: banco turismo_test inexistente) aparece só como "Command failed"
    const { stdout, stderr } = err as { stdout?: Buffer; stderr?: Buffer }
    throw new Error(
      `prisma migrate deploy falhou no banco de teste:\n${stdout?.toString() ?? ''}${stderr?.toString() ?? ''}`,
    )
  }
}
