import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
}))
vi.mock('next-auth/react', () => ({ signIn: vi.fn() }))

import Page from './page'

describe('cadastro/guia', () => {
  it('mostra o formulario de cadastro', () => {
    render(<Page />)
    expect(screen.getByText('Cadastro de guia')).toBeTruthy()
    expect(screen.queryByText('Cadastro de guias e operadoras em breve')).toBeNull()
  })
})
