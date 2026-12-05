import * as Sentry from '@sentry/node'
import type { ErrorEvent, EventHint } from '@sentry/node'

// O hook onError do SDK captura todo erro; 4xx é erro do cliente, não do servidor
export function dropClientErrors(event: ErrorEvent, hint: EventHint): ErrorEvent | null {
  const status = (hint.originalException as { statusCode?: unknown } | null | undefined)?.statusCode
  return typeof status === 'number' && status < 500 ? null : event
}

/**
 * Initialize Sentry error monitoring.
 * MUST be called before creating the Fastify app instance.
 * Gracefully no-ops if SENTRY_DSN is not set (per D-10).
 */
export function initSentry(): void {
  const dsn = process.env.SENTRY_DSN
  if (!dsn) {
    // No DSN — Sentry disabled. App continues normally.
    return
  }

  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV ?? 'development',
    tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
    beforeSend: dropClientErrors,
  })
}

export { Sentry }
