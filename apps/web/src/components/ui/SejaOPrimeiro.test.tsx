import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

const flag = vi.hoisted(() => ({ EM_BREVE: true }))
vi.mock('@/src/lib/em-breve', () => flag)

import SejaOPrimeiro from './SejaOPrimeiro'

afterEach(() => cleanup())

describe('SejaOPrimeiro', () => {
  it('mesmo com EM_BREVE ligado: leva ao cadastro de guia', () => {
    render(<SejaOPrimeiro />)
    expect(screen.getByText('Seja o primeiro a se cadastrar')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Quero me cadastrar' })).toHaveAttribute(
      'href',
      '/cadastro/guia',
    )
    expect(screen.queryByRole('link', { name: 'Escrever para a CAPI' })).toBeNull()
  })
})
