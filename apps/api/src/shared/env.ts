import { z } from 'zod'

export const envSchema = z
  .object({
    DATABASE_URL: z.string().min(1),
    JWT_SECRET: z.string().min(32, 'JWT_SECRET deve ter ao menos 32 caracteres'),
    MP_ACCESS_TOKEN: z.string().min(1),
    MP_WEBHOOK_SECRET: z.string().min(1),
    CPF_SECRET: z.string().min(1),
    ANONYMIZATION_SALT: z.string().min(1),
    // Cloudflare R2
    CLOUDFLARE_ACCOUNT_ID: z.string().min(1),
    CLOUDFLARE_API_TOKEN: z.string().min(1),
    R2_BUCKET_NAME: z.string().min(1),
    R2_PUBLIC_URL: z.string().min(1),
    // Bucket PRIVADO dos comprovantes de guia (obrigatório em produção, checado em credential.storage)
    R2_CREDENTIALS_BUCKET: z.string().optional(),
    // Email
    // Brevo tem prioridade; sem ele, Resend (ver shared/email.ts)
    BREVO_API_KEY: z.string().optional(),
    RESEND_API_KEY: z.string().optional(),
    EMAIL_FROM: z.string().optional(),
    // Optional with defaults — won't block startup in development
    APP_URL: z.string().url().optional(),
    CORS_ORIGIN: z.string().optional(),
    WEB_URL: z.string().optional(),
    // Segredo compartilhado com a web: autentica o x-client-ip repassado (ver client-ip.ts)
    INTERNAL_PROXY_SECRET: z.string().min(16).optional(),
    // Proxies confiáveis à frente da API (Railway: 1)
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).optional(),
    // Variável definida em branco no host conta como ausente
    SENTRY_DSN: z.preprocess((v) => (v === '' ? undefined : v), z.string().url().optional()),
    // OpenTelemetry
    OTEL_EXPORTER_OTLP_ENDPOINT: z.string().url().optional(),
    OTEL_EXPORTER_OTLP_HEADERS: z.string().optional(),
    OTEL_SERVICE_NAME: z.string().default('capi-api'),
    LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    // Data de lançamento (ISO com fuso): antes dela as reservas são recusadas (ver lancamento.ts)
    LANCAMENTO: z.string().optional(),
    BOOKING_EXPIRY_MINUTES: z.coerce.number().int().positive().default(31),
    // pix_fixo: cobrança na chave PIX da plataforma, confirmada à mão pelo super-admin
    // (enquanto não há CNPJ). Voltar ao Mercado Pago = trocar só esta variável.
    PAYMENT_MODE: z.enum(['mercadopago', 'pix_fixo']).default('mercadopago'),
    PIX_KEY: z.string().optional(),
    PIX_MERCHANT_NAME: z.string().optional(),
    PIX_MERCHANT_CITY: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.PAYMENT_MODE === 'pix_fixo') {
      for (const name of ['PIX_KEY', 'PIX_MERCHANT_NAME', 'PIX_MERCHANT_CITY'] as const) {
        if (!data[name]?.trim()) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `${name} é obrigatório com PAYMENT_MODE=pix_fixo`,
            path: [name],
          })
        }
      }
    }
    if (data.NODE_ENV !== 'production') return
    if (!data.CORS_ORIGIN) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          'CORS_ORIGIN é obrigatório em produção (senão a API rejeitará todas as requests do browser)',
        path: ['CORS_ORIGIN'],
      })
    }
    if (!data.R2_CREDENTIALS_BUCKET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          'R2_CREDENTIALS_BUCKET é obrigatório em produção para armazenar comprovantes de guia',
        path: ['R2_CREDENTIALS_BUCKET'],
      })
    }
    if (!data.SENTRY_DSN) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          'SENTRY_DSN é obrigatório em produção (sem ele nenhum erro chega ao monitoramento)',
        path: ['SENTRY_DSN'],
      })
    }
  })

export function validateEnv(): void {
  const result = envSchema.safeParse(process.env)
  if (!result.success) {
    const details = result.error.issues
      .map((i) => `  • ${i.path.join('.')}: ${i.message}`)
      .join('\n')
    console.error(`\n[STARTUP] FATAL — variáveis de ambiente inválidas ou ausentes:\n${details}\n`)
    process.exit(1)
  }
}
