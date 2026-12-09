import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('next/navigation', () => ({
  usePathname: () => '/destinos/serra/guias/g1',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  notFound: () => {
    throw new Error('notFound')
  },
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ status: 'unauthenticated', data: null }),
}))
vi.mock('@/src/components/layout/PublicLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
vi.mock('@/src/components/layout/AccountMenu', () => ({ AccountMenu: () => null }))
vi.mock('@/src/components/ui/SlotPicker', () => ({ default: () => <div>seletor-de-datas</div> }))

import GuideProfilePage from './page'

const slot = {
  id: 's1',
  startsAt: '2026-12-10T12:00:00.000Z',
  capacity: 8,
  booked: 0,
  status: 'OPEN',
  available: true,
  maxPax: 8,
}

describe('Guia do destino — antes do lançamento', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  function stubApi() {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              id: 'g1',
              name: 'Ana Guia',
              photoUrl: null,
              bio: null,
              specialties: [],
              regions: [],
              portfolioPhotos: [],
              tenantSlug: 'agencia-x',
              packages: [
                {
                  id: 'p1',
                  name: 'Trilha do Boqueirão',
                  description: 'x',
                  duration: 4,
                  price: 150,
                  difficulty: 'EASY',
                  departureSlots: [slot],
                },
              ],
            }),
            { status: 200 },
          ),
      ),
    )
  }

  async function renderPage() {
    render(
      await GuideProfilePage({
        params: Promise.resolve({ 'destination-slug': 'serra', 'guide-id': 'g1' }),
      }),
    )
  }

  it('LANCAMENTO futuro: mostra o texto de datas no lugar do seletor', async () => {
    vi.stubEnv('LANCAMENTO', '2099-12-18T00:00:00-03:00')
    stubApi()
    await renderPage()

    expect(screen.getByText('Datas e reservas a partir de 18/12')).toBeInTheDocument()
    expect(screen.queryByText('seletor-de-datas')).not.toBeInTheDocument()
  })

  it('LANCAMENTO passado: mostra o seletor de datas', async () => {
    vi.stubEnv('LANCAMENTO', '2020-01-01T00:00:00-03:00')
    stubApi()
    await renderPage()

    expect(screen.getByText('seletor-de-datas')).toBeInTheDocument()
    expect(screen.queryByText(/Datas e reservas a partir de/)).not.toBeInTheDocument()
  })
})
