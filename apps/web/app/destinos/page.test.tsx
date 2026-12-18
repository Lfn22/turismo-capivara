import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('next/navigation', () => ({
  usePathname: () => '/destinos',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))
vi.mock('@/src/components/layout/PublicLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
vi.mock('@/src/components/layout/AccountMenu', () => ({ AccountMenu: () => null }))
// Extras do modo edição: fora do escopo desta tela pública
vi.mock('@/src/components/edit-mode/NewDestinationButton', () => ({
  NewDestinationButton: () => null,
}))

import DestinosPage from './page'

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status })
}

function destino(slug: string, title: string) {
  return {
    id: `id-${slug}`,
    slug,
    title,
    subtitle: null,
    state: 'PI',
    heroImageUrl: null,
    heroImageBlurDataUrl: null,
  }
}

describe('DestinosPage — lista de destinos', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('com destinos, cada card leva a /destinos/{slug}', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        json({
          data: [destino('serra-da-capivara', 'Serra da Capivara'), destino('jalapao', 'Jalapão')],
        }),
      ),
    )

    const { container } = render(await DestinosPage())

    expect(screen.getByText('Serra da Capivara')).toBeInTheDocument()
    expect(screen.getByText('Jalapão')).toBeInTheDocument()
    expect(container.querySelector('a[href="/destinos/serra-da-capivara"]')).not.toBeNull()
    expect(container.querySelector('a[href="/destinos/jalapao"]')).not.toBeNull()
    expect(screen.getByRole('link', { name: 'CAPI — página inicial' })).toHaveAttribute('href', '/')
    expect(screen.queryByText('Nenhum destino cadastrado')).not.toBeInTheDocument()
    expect(screen.queryByText('Erro ao carregar destinos')).not.toBeInTheDocument()
  })

  it('sem destinos, mostra o EmptyState com "Explorar guias" levando a /guias', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json([])),
    )

    render(await DestinosPage())

    expect(screen.getByText('Nenhum destino cadastrado')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Explorar guias' })).toHaveAttribute('href', '/guias')
  })

  it('erro da API mostra o alerta com "Tentar novamente"', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json({ error: 'x' }, 500)),
    )

    render(await DestinosPage())

    expect(screen.getByText('Erro ao carregar destinos')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Tentar novamente/ })).toHaveAttribute(
      'href',
      '/destinos',
    )
    expect(screen.queryByText('Nenhum destino cadastrado')).not.toBeInTheDocument()
  })

  it('fetch rejeitado (rede) também mostra o alerta', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('rede inacessível')
      }),
    )

    render(await DestinosPage())

    expect(screen.getByText('Erro ao carregar destinos')).toBeInTheDocument()
  })
})
