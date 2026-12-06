import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'

const flags = vi.hoisted(() => ({ emBreve: false }))
vi.mock('@/src/lib/em-breve', () => ({
  get EM_BREVE() {
    return flags.emBreve
  },
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
}))
vi.mock('next-auth/react', () => ({ signIn: vi.fn() }))

import Page from './page'

describe('onboarding — modo em breve', () => {
  afterEach(() => {
    flags.emBreve = false
  })

  it('com a flag ligada mostra o aviso e nao monta o formulario', () => {
    flags.emBreve = true
    render(<Page />)
    expect(screen.getByText('Cadastro de guias e operadoras em breve')).toBeTruthy()
    expect(
      screen.getByText(
        'Estamos preparando a abertura. Quer ser avisado? Escreva para suportecapitur@gmail.com.',
      ),
    ).toBeTruthy()
    const link = screen.getByRole('link', { name: 'Escrever para a CAPI' })
    expect(link.getAttribute('href')).toBe('mailto:suportecapitur@gmail.com')
    expect(screen.queryByText('Sou operadora')).toBeNull()
  })

  it('com a flag desligada mostra o formulario', () => {
    render(<Page />)
    expect(screen.getByText('Sou operadora')).toBeTruthy()
    expect(screen.queryByText('Cadastro de guias e operadoras em breve')).toBeNull()
  })
})
