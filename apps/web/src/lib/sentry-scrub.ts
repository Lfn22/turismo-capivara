import type { Breadcrumb, Event } from '@sentry/nextjs'

const QUERY_KEYS = ['http.query', 'url.query']
const URL_KEYS = ['http.target', 'http.url', 'url', 'url.full']
const BREADCRUMB_URL_KEYS = ['url', 'from', 'to']

// URL sem query string: tokens e e-mails vão na query e não podem ir para o Sentry
function pathOnly(url: string): string {
  const i = url.search(/[?#]/)
  return i === -1 ? url : url.slice(0, i)
}

// O Referer de um fetch same-origin carrega a URL da página com o token na query
function scrubHeaders(headers: Record<string, string>): void {
  for (const key of Object.keys(headers)) {
    const name = key.toLowerCase()
    if (name === 'cookie' || name === 'authorization') delete headers[key]
    else if (name === 'referer') headers[key] = pathOnly(headers[key])
  }
}

function pathOnlyKeys(data: Record<string, unknown>, keys: string[]): void {
  for (const key of keys) {
    const value = data[key]
    if (typeof value === 'string') data[key] = pathOnly(value)
  }
}

function scrubSpanData(data: Record<string, unknown> | undefined): void {
  if (!data) return
  for (const key of QUERY_KEYS) delete data[key]
  pathOnlyKeys(data, URL_KEYS)
}

// LGPD: mesma regra da API (apps/api/src/shared/sentry.ts, scrubRequest)
export function scrubEvent<T extends Event>(event: T): T {
  if (event.request) {
    delete event.request.data
    delete event.request.query_string
    delete event.request.cookies
    if (event.request.url) event.request.url = pathOnly(event.request.url)
    if (event.request.headers) scrubHeaders(event.request.headers)
  }
  scrubSpanData(event.contexts?.trace?.data)
  for (const span of event.spans ?? []) scrubSpanData(span.data)
  return event
}

export function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
  if (breadcrumb.data) pathOnlyKeys(breadcrumb.data, BREADCRUMB_URL_KEYS)
  return breadcrumb
}
