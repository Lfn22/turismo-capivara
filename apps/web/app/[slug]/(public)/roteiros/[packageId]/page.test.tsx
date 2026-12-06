import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/agencia-x/roteiros/p1',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: null, status: 'unauthenticated' }),
}))

const flags = vi.hoisted(() => ({ emBreve: false }))
vi.mock('@/src/lib/em-breve', () => ({
  get EM_BREVE() {
    return flags.emBreve
  },
}))

import RoteiroPage from './page'

function json(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200 })
}

describe('Roteiro (público) — bloco "Seu guia"', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('mostra o condutor achado pelo User.id na lista de guias do roteiro', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.endsWith('/tenants/agencia-x/packages/p1')) {
          return json({
            id: 'p1',
            name: 'Trilha',
            description: 'd',
            duration: 4,
            price: '150',
            difficulty: 'EASY',
            conductorId: 'u1',
            departureSlots: [],
            photos: [],
            highlights: [],
          })
        }
        if (url.endsWith('/packages/p1/guides')) {
          return json([
            {
              guideId: 'gp1',
              userId: 'u1',
              name: 'Ana Condutora',
              photoUrl: null,
              especialidades: [],
            },
          ])
        }
        return new Response('{}', { status: 404 })
      }),
    )

    render(await RoteiroPage({ params: Promise.resolve({ slug: 'agencia-x', packageId: 'p1' }) }))

    expect(screen.getByText('Seu guia')).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /Ana Condutora[\s\S]*Guia verificado/ }),
    ).toHaveAttribute('href', '/agencia-x/guias/gp1')
  })

  it('"Datas abertas" conta só horários livres (available), não vagas', async () => {
    const slot = { startsAt: '2026-12-10T12:00:00.000Z', capacity: 8, status: 'OPEN', maxPax: 8 }
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.endsWith('/tenants/agencia-x/packages/p1')) {
          return json({
            id: 'p1',
            name: 'Trilha',
            description: 'd',
            duration: 4,
            price: '150',
            difficulty: 'EASY',
            conductorId: 'u1',
            departureSlots: [
              { ...slot, id: 's1', booked: 0, available: true },
              { ...slot, id: 's2', booked: 3, available: false },
            ],
            photos: [],
            highlights: [],
          })
        }
        return new Response('[]', { status: 200 })
      }),
    )

    render(await RoteiroPage({ params: Promise.resolve({ slug: 'agencia-x', packageId: 'p1' }) }))

    const label = screen.getByText('Datas abertas')
    expect(label.parentElement).toHaveTextContent(/Datas abertas\s*1/)
  })
})

describe('Roteiro (público) — modo em breve', () => {
  const slot = { startsAt: '2026-12-10T12:00:00.000Z', capacity: 8, status: 'OPEN', maxPax: 8 }

  function stubApi(destination: boolean) {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.endsWith('/tenants/agencia-x/packages/p1')) {
          return json({
            id: 'p1',
            name: 'Trilha',
            description: 'd',
            duration: 4,
            price: '150',
            difficulty: 'EASY',
            conductorId: 'u1',
            departureSlots: [{ ...slot, id: 's1', booked: 0, available: true }],
            photos: [],
            highlights: [],
          })
        }
        if (destination && url.endsWith('/tenants/agencia-x/destination')) {
          return json({ slug: 'sao-raimundo' })
        }
        return new Response('[]', { status: 200 })
      }),
    )
  }

  async function renderPage() {
    render(await RoteiroPage({ params: Promise.resolve({ slug: 'agencia-x', packageId: 'p1' }) }))
  }

  afterEach(() => {
    vi.unstubAllGlobals()
    flags.emBreve = false
  })

  it('ligado com destino: mostra o formulário de aviso, sem PIX nem barra de reserva', async () => {
    flags.emBreve = true
    stubApi(true)
    await renderPage()

    expect(screen.getByText('Reservas em breve — me avise')).toBeInTheDocument()
    expect(screen.queryByText('Pagamento seguro via PIX')).not.toBeInTheDocument()
    expect(screen.queryByText('Ver datas')).not.toBeInTheDocument()
  })

  it('ligado sem destino: mostra o aviso com título e descrição exatos', async () => {
    flags.emBreve = true
    stubApi(false)
    await renderPage()

    expect(screen.getByText('Reservas em breve')).toBeInTheDocument()
    expect(
      screen.getByText('Estamos abrindo as reservas. Deixe seu contato e avisamos quando abrir.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Pagamento seguro via PIX')).not.toBeInTheDocument()
  })

  it('desligado: comportamento atual (PIX e barra de reserva aparecem)', async () => {
    stubApi(true)
    await renderPage()

    expect(screen.getByText('Pagamento seguro via PIX')).toBeInTheDocument()
    expect(screen.getByText('Ver datas')).toBeInTheDocument()
    expect(screen.queryByText('Reservas em breve — me avise')).not.toBeInTheDocument()
  })
})
