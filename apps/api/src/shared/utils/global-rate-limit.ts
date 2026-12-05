import type { RateLimitPluginOptions } from '@fastify/rate-limit'
import { clientIp, isInternalWithoutClient } from './client-ip'

export const globalRateLimit: RateLimitPluginOptions = {
  global: true,
  max: 100,
  timeWindow: '1 minute',
  // Cliente final, mesmo quando a chamada chega pelo servidor web (ver client-ip.ts)
  keyGenerator: (req) => clientIp(req),
  // Render SSR da web (interno, sem cliente) não consome o balde de ninguém
  allowList: (req) => isInternalWithoutClient(req),
  addHeaders: {
    'x-ratelimit-limit': true,
    'x-ratelimit-remaining': true,
    'x-ratelimit-reset': true,
    'retry-after': true,
  },
  errorResponseBuilder: (_req, context) => ({
    statusCode: 429,
    error: 'Too Many Requests',
    message: `Muitas requisições — tente novamente em ${Math.ceil(context.ttl / 1000)}s`,
  }),
}
