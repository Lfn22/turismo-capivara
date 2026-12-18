import { describe, expect, it, vi } from 'vitest'
import { checkPublicResource, existenceCheck } from './public-not-found'

const API = 'http://api.test'

function fakeFetch(status: number, body: unknown = {}) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status }))
}

describe('existenceCheck', () => {
  it('mapeia cada página pública de detalhe para o endpoint da API', () => {
    expect(existenceCheck('/destinos/serra')).toEqual({ path: '/destinations/serra' })
    expect(existenceCheck('/destinos/serra/guias/g1')).toEqual({
      path: '/destinations/serra/guides/g1',
    })
    expect(existenceCheck('/destinos/serra/roteiros/p1')).toEqual({
      path: '/destinations/serra/packages',
      listId: 'p1',
    })
    expect(existenceCheck('/guias/g1')).toEqual({ path: '/guides/g1' })
    expect(existenceCheck('/capi/roteiros/p1')).toEqual({ path: '/tenants/capi/packages/p1' })
    expect(existenceCheck('/capi/guias/g1')).toEqual({ path: '/tenants/capi/guides/g1' })
  })

  it('ignora barra final', () => {
    expect(existenceCheck('/guias/g1/')).toEqual({ path: '/guides/g1' })
  })

  it('não se aplica a listagens, painel e super-admin', () => {
    expect(existenceCheck('/destinos')).toBeNull()
    expect(existenceCheck('/guias')).toBeNull()
    expect(existenceCheck('/destinos/serra/guias')).toBeNull()
    expect(existenceCheck('/capi/roteiros')).toBeNull()
    expect(existenceCheck('/capi/painel/roteiros/p1')).toBeNull()
    expect(existenceCheck('/super-admin/roteiros/novo')).toBeNull()
    expect(existenceCheck('/super-admin/guias/x')).toBeNull()
  })
})

describe('checkPublicResource', () => {
  it('retorna null fora das páginas públicas de detalhe, sem chamar a API', async () => {
    const f = fakeFetch(200)
    expect(await checkPublicResource('/capi/painel/dashboard', API, f)).toBeNull()
    expect(f).not.toHaveBeenCalled()
  })

  it('"missing" quando a API responde 404', async () => {
    const f = fakeFetch(404)
    expect(await checkPublicResource('/guias/nao-existe', API, f)).toBe('missing')
    expect(f).toHaveBeenCalledWith('http://api.test/guides/nao-existe', expect.anything())
  })

  it('"ok" quando a API responde 200', async () => {
    expect(await checkPublicResource('/guias/g1', API, fakeFetch(200))).toBe('ok')
  })

  it('"ok" quando a API falha (5xx ou erro de rede): a página decide sozinha', async () => {
    expect(await checkPublicResource('/guias/g1', API, fakeFetch(500))).toBe('ok')
    const boom = vi.fn(async () => {
      throw new Error('ECONNREFUSED')
    })
    expect(await checkPublicResource('/guias/g1', API, boom)).toBe('ok')
  })

  it('roteiro do destino: "missing" quando o id não está na lista do destino', async () => {
    const f = fakeFetch(200, [{ id: 'p1', tenantSlug: 'capi' }])
    expect(await checkPublicResource('/destinos/serra/roteiros/p1', API, f)).toBe('ok')
    expect(await checkPublicResource('/destinos/serra/roteiros/p2', API, f)).toBe('missing')
  })

  it('roteiro do destino: "missing" quando o destino não existe', async () => {
    expect(await checkPublicResource('/destinos/x/roteiros/p1', API, fakeFetch(404))).toBe(
      'missing',
    )
  })
})
