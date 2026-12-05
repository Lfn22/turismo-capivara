import * as Sentry from '@sentry/node'
import type { ErrorEvent, Event, EventHint } from '@sentry/node'
import { pathOnly } from './utils/log-url'

// O hook onError do SDK captura todo erro; 4xx é erro do cliente, não do servidor
export function dropClientErrors(event: ErrorEvent, hint: EventHint): ErrorEvent | null {
  const status = (hint.originalException as { statusCode?: unknown } | null | undefined)?.statusCode
  return typeof status === 'number' && status < 500 ? null : event
}

const QUERY_KEYS = ['http.query', 'url.query']
const URL_KEYS = ['http.target', 'http.url', 'url', 'url.full']

function scrubSpanData(data: Record<string, unknown> | undefined): void {
  if (!data) return
  for (const key of QUERY_KEYS) delete data[key]
  for (const key of URL_KEYS) {
    const value = data[key]
    if (typeof value === 'string') data[key] = pathOnly(value)
  }
}

// LGPD: corpo e query das rotas de reserva carregam CPF e e-mail do turista; não saem daqui
export function scrubRequest<T extends Event>(event: T): T {
  if (event.request) {
    delete event.request.data
    delete event.request.query_string
    delete event.request.cookies
    if (event.request.url) event.request.url = pathOnly(event.request.url)
  }
  scrubSpanData(event.contexts?.trace?.data)
  for (const span of event.spans ?? []) scrubSpanData(span.data)
  return event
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
    beforeSend: (event, hint) => {
      const kept = dropClientErrors(event, hint)
      return kept && scrubRequest(kept)
    },
    beforeSendTransaction: scrubRequest,
  })
}

export { Sentry }
