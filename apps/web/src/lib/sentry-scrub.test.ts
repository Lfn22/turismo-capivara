import { describe, expect, it } from 'vitest'
import type { Breadcrumb, Event } from '@sentry/nextjs'
import { scrubBreadcrumb, scrubEvent } from './sentry-scrub'

describe('scrubEvent', () => {
  it('apaga corpo, query e cookies e deixa só o caminho na URL', () => {
    const event: Event = {
      request: {
        url: 'https://capiturismo.com.br/cancelar?token=abc',
        data: { cpf: '1' },
        query_string: 'token=abc',
        cookies: { a: '1' },
      },
    }
    const out = scrubEvent(event)
    expect(out.request?.url).toBe('https://capiturismo.com.br/cancelar')
    expect(out.request).not.toHaveProperty('data')
    expect(out.request).not.toHaveProperty('query_string')
    expect(out.request).not.toHaveProperty('cookies')
  })

  it('limpa query e URL nos dados dos spans e do trace', () => {
    const event: Event = {
      contexts: { trace: { data: { 'http.query': 'a=1', 'http.target': '/x?a=1' } } },
      spans: [
        {
          data: { 'url.full': 'https://x/api?email=a@b.c', 'url.query': 'email=a@b.c' },
        },
      ],
    } as unknown as Event
    const out = scrubEvent(event)
    const span = out.spans?.[0]?.data as Record<string, unknown>
    expect(span['url.full']).toBe('https://x/api')
    expect(span).not.toHaveProperty('url.query')
    const trace = out.contexts?.trace?.data as Record<string, unknown>
    expect(trace).not.toHaveProperty('http.query')
    expect(trace['http.target']).toBe('/x')
  })

  it('deixa só o caminho no Referer', () => {
    const url = 'https://capiturismo.com.br/x/minha-reserva/cancelar?token=abc'
    const out = scrubEvent({ request: { headers: { Referer: url } } } as Event)
    expect(out.request?.headers?.Referer).toBe(
      'https://capiturismo.com.br/x/minha-reserva/cancelar',
    )
  })

  it('trata referer em minúsculas', () => {
    const url = 'https://capiturismo.com.br/x/minha-reserva/cancelar?token=abc'
    const out = scrubEvent({ request: { headers: { referer: url } } } as Event)
    expect(out.request?.headers?.referer).toBe(
      'https://capiturismo.com.br/x/minha-reserva/cancelar',
    )
  })

  it('apaga cookie e Authorization dos headers', () => {
    const out = scrubEvent({
      request: { headers: { cookie: 'a=1', Authorization: 'Bearer x', Accept: '*/*' } },
    } as Event)
    expect(out.request?.headers).toEqual({ Accept: '*/*' })
  })

  it('remove query e fragmento da URL', () => {
    const out = scrubEvent({ request: { url: 'https://a.com/p?token=1#frag' } } as Event)
    expect(out.request?.url).toBe('https://a.com/p')
    expect(scrubBreadcrumb({ data: { to: '/b#x' } }).data).toEqual({ to: '/b' })
  })

  it('devolve evento sem request sem erro', () => {
    const event: Event = { message: 'oi' }
    expect(scrubEvent(event)).toEqual({ message: 'oi' })
  })
})

describe('scrubBreadcrumb', () => {
  it('deixa só o caminho em from e to na navegação', () => {
    const b: Breadcrumb = { category: 'navigation', data: { from: '/a?token=1', to: '/b?email=x' } }
    expect(scrubBreadcrumb(b).data).toEqual({ from: '/a', to: '/b' })
  })

  it('deixa só o caminho em data.url no fetch', () => {
    const b: Breadcrumb = {
      category: 'fetch',
      data: { url: '/api/reservas?email=a@b.c', method: 'GET' },
    }
    expect(scrubBreadcrumb(b).data).toEqual({ url: '/api/reservas', method: 'GET' })
  })

  it('aceita breadcrumb sem data', () => {
    expect(scrubBreadcrumb({ message: 'x' })).toEqual({ message: 'x' })
  })
})
