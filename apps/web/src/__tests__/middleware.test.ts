// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// O middleware escolhe o nome do cookie de sessão ao carregar o módulo
vi.hoisted(() => {
  process.env.NEXTAUTH_URL = 'http://localhost:3000'
  delete process.env.VERCEL
})

vi.mock('next-auth/jwt', () => ({
  decode: vi.fn(),
  encode: vi.fn(),
}))
vi.mock('@/src/lib/api-token', () => ({
  ensureFreshApiToken: vi.fn(),
}))

import { decode } from 'next-auth/jwt'
import { ensureFreshApiToken } from '@/src/lib/api-token'
import middleware from '../../middleware'

function redirectOf(res: Response) {
  const url = new URL(res.headers.get('location')!)
  return { host: url.host, target: url.pathname + url.search }
}

describe('middleware sem sessão', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('/minha-conta sem sessão → /login', async () => {
    const res = await middleware(new NextRequest('http://localhost:3000/minha-conta'))
    expect(redirectOf(res)).toEqual({
      host: 'localhost:3000',
      target: '/login?callbackUrl=%2Fminha-conta',
    })
  })

  it('/minha-conta/viagens sem sessão → /login', async () => {
    const res = await middleware(new NextRequest('http://localhost:3000/minha-conta/viagens'))
    expect(redirectOf(res)).toEqual({
      host: 'localhost:3000',
      target: '/login?callbackUrl=%2Fminha-conta%2Fviagens',
    })
  })

  it('preserva a query no callbackUrl', async () => {
    const res = await middleware(
      new NextRequest('http://localhost:3000/minha-conta/viagens?aba=passadas'),
    )
    expect(redirectOf(res)).toEqual({
      host: 'localhost:3000',
      target: '/login?callbackUrl=%2Fminha-conta%2Fviagens%3Faba%3Dpassadas',
    })
  })

  it('painel da operadora continua indo para o login do slug', async () => {
    const res = await middleware(
      new NextRequest('http://localhost:3000/serra-viva/painel/dashboard'),
    )
    expect(redirectOf(res)).toEqual({
      host: 'localhost:3000',
      target: '/serra-viva/login?callbackUrl=%2Fserra-viva%2Fpainel%2Fdashboard',
    })
  })

  it('/guia continua indo para /login', async () => {
    const res = await middleware(new NextRequest('http://localhost:3000/guia'))
    expect(redirectOf(res)).toEqual({
      host: 'localhost:3000',
      target: '/login?callbackUrl=%2Fguia',
    })
  })
})

describe('middleware com sessão', () => {
  it('/minha-conta com sessão de CLIENTE passa direto', async () => {
    vi.mocked(decode).mockResolvedValue({ role: 'CLIENTE' } as never)
    vi.mocked(ensureFreshApiToken).mockResolvedValue({
      status: 'ok',
      token: { role: 'CLIENTE' },
    } as never)
    const req = new NextRequest('http://localhost:3000/minha-conta', {
      headers: { cookie: 'next-auth.session-token=x' },
    })
    const res = await middleware(req)
    expect(res.headers.get('location')).toBeNull()
  })
})
