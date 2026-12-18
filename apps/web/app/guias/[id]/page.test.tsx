import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'

const notFound = vi.fn(() => {
  throw new Error('NEXT_NOT_FOUND')
})
vi.mock('next/navigation', () => ({
  usePathname: () => '/guias/g1',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  notFound: () => notFound(),
}))
vi.mock('@/src/components/layout/PublicLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
vi.mock('@/src/components/layout/AccountMenu', () => ({ AccountMenu: () => null }))

import GuiaProfilePage from './page'

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status })
}

describe('GuiaProfilePage — perfil público do guia', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    notFound.mockClear()
  })

  it('mostra o nome, o botão "Ver todos os guias" para /guias e o logo para /', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.endsWith('/guides/g1')) {
          return json({
            id: 'g1',
            name: 'Ana Guia',
            bio: 'Guia na Serra da Capivara',
            photoUrl: null,
            specialties: ['Trilhas'],
            regions: ['São Raimundo Nonato'],
            portfolioPhotos: [],
          })
        }
        if (url.endsWith('/guides/g1/packages')) return json([])
        if (url.endsWith('/guides/g1/testimonials')) return json({ testimonials: [] })
        return json({}, 404)
      }),
    )

    render(await GuiaProfilePage({ params: Promise.resolve({ id: 'g1' }) }))

    expect(screen.getByRole('heading', { level: 1, name: 'Ana Guia' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Ver todos os guias/ })).toHaveAttribute(
      'href',
      '/guias',
    )
    expect(screen.getByRole('link', { name: 'CAPI — página inicial' })).toHaveAttribute('href', '/')
    expect(notFound).not.toHaveBeenCalled()
  })

  it('guia inexistente (404) chama notFound()', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json({ error: 'GUIDE_NOT_FOUND' }, 404)),
    )

    await expect(
      GuiaProfilePage({ params: Promise.resolve({ id: 'nao-existe' }) }),
    ).rejects.toThrow('NEXT_NOT_FOUND')
    expect(notFound).toHaveBeenCalledTimes(1)
  })
})
