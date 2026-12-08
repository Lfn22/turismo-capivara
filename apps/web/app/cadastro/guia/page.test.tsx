import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('@/src/lib/em-breve', () => ({ EM_BREVE: true }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
}))
vi.mock('next-auth/react', () => ({ signIn: vi.fn() }))

import Page from './page'

describe('cadastro/guia', () => {
  it('mostra o formulario mesmo com EM_BREVE ligado', () => {
    render(<Page />)
    expect(screen.getByText('Cadastro de guia')).toBeTruthy()
    expect(screen.queryByText('Cadastro de guias e operadoras em breve')).toBeNull()
  })
})
