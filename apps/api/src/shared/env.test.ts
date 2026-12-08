import { describe, it, expect } from 'vitest'
import { envSchema } from './env'

const base = {
  DATABASE_URL: 'postgresql://u:p@127.0.0.1:5432/x',
  JWT_SECRET: 'x'.repeat(32),
  MP_ACCESS_TOKEN: 't',
  MP_WEBHOOK_SECRET: 's',
  CPF_SECRET: 'c',
  ANONYMIZATION_SALT: 'a',
  CLOUDFLARE_ACCOUNT_ID: 'acc',
  CLOUDFLARE_API_TOKEN: 'tok',
  R2_BUCKET_NAME: 'b',
  R2_PUBLIC_URL: 'https://r2.example',
}
const prod = {
  ...base,
  NODE_ENV: 'production',
  CORS_ORIGIN: 'https://capi.example',
  R2_CREDENTIALS_BUCKET: 'cred',
}
const DSN = 'https://key@o1.ingest.sentry.io/1'

describe('envSchema — SENTRY_DSN', () => {
  it('produção sem SENTRY_DSN é inválida e aponta a variável', () => {
    const r = envSchema.safeParse(prod)
    expect(r.success).toBe(false)
    expect(r.error!.issues.map((i) => i.path.join('.'))).toContain('SENTRY_DSN')
  })
  it('produção com SENTRY_DSN é válida', () => {
    expect(envSchema.safeParse({ ...prod, SENTRY_DSN: DSN }).success).toBe(true)
  })
  it('desenvolvimento sem SENTRY_DSN é válido', () => {
    expect(envSchema.safeParse(base).success).toBe(true)
  })
  it('SENTRY_DSN que não é URL é inválido em qualquer ambiente', () => {
    expect(envSchema.safeParse({ ...base, SENTRY_DSN: 'abc' }).success).toBe(false)
  })
  it('SENTRY_DSN em branco conta como ausente: válido em desenvolvimento, inválido em produção', () => {
    expect(envSchema.safeParse({ ...base, SENTRY_DSN: '' }).success).toBe(true)
    const r = envSchema.safeParse({ ...prod, SENTRY_DSN: '' })
    expect(r.success).toBe(false)
    expect(r.error!.issues.map((i) => i.message)).toContain(
      'SENTRY_DSN é obrigatório em produção (sem ele nenhum erro chega ao monitoramento)',
    )
  })
})

describe('envSchema — LANCAMENTO', () => {
  it.each(['', '2026-12-18T00:00:00-03:00', '18/12/2026'])(
    'aceita LANCAMENTO=%j sem falhar',
    (value) => {
      expect(envSchema.safeParse({ ...base, LANCAMENTO: value }).success).toBe(true)
    },
  )
})
