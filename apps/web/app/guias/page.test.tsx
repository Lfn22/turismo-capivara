import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('@/src/components/layout/PublicLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
vi.mock('@/src/components/layout/AccountMenu', () => ({ AccountMenu: () => null }))

import GuiasPage from './page'

function respostaJson(body: unknown, ok = true) {
  return new Response(JSON.stringify(body), { status: ok ? 200 : 500 })
}

describe('GuiasPage — todos os guias da plataforma', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('lista os guias com links para o perfil global e o contador', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        respostaJson([
          { id: 'g1', name: 'Ana Guia', photoUrl: null, specialties: ['Trilhas'], packageCount: 3 },
          { id: 'g2', name: 'Bruno Guia', photoUrl: null, specialties: [] },
        ]),
      ),
    )

    const { container } = render(await GuiasPage())

    expect(screen.getByText('Ana Guia')).toBeInTheDocument()
    expect(screen.getByText('Bruno Guia')).toBeInTheDocument()
    expect(screen.getByText('3 roteiros')).toBeInTheDocument()
    expect(container.querySelector('a[href="/guias/g1"]')).not.toBeNull()
    expect(container.querySelector('a[href="/guias/g2"]')).not.toBeNull()
    // Barra de navegação: o logo volta para a home
    expect(screen.getByRole('link', { name: 'CAPI — página inicial' })).toHaveAttribute('href', '/')
    // O número fica num <strong> separado: compara o texto completo do parágrafo
    expect(
      screen.getByText(
        (_, el) => el?.tagName === 'P' && /^2\s+guias disponíveis$/.test(el.textContent ?? ''),
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText('Seja o primeiro a se cadastrar')).not.toBeInTheDocument()
  })

  it('mostra o SejaOPrimeiro quando não há guias', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => respostaJson([])),
    )

    render(await GuiasPage())

    expect(screen.getByText('Seja o primeiro a se cadastrar')).toBeInTheDocument()
  })

  it('mostra o SejaOPrimeiro quando a API responde com erro', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => respostaJson({ error: 'x' }, false)),
    )

    render(await GuiasPage())

    expect(screen.getByText('Seja o primeiro a se cadastrar')).toBeInTheDocument()
  })

  it('mostra o SejaOPrimeiro quando o fetch rejeita', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('rede inacessível')
      }),
    )

    render(await GuiasPage())

    expect(screen.getByText('Seja o primeiro a se cadastrar')).toBeInTheDocument()
  })
})
