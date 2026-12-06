import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

const flag = vi.hoisted(() => ({ EM_BREVE: false }))
vi.mock('@/src/lib/em-breve', () => flag)

import SejaOPrimeiro from './SejaOPrimeiro'

afterEach(() => cleanup())

describe('SejaOPrimeiro', () => {
  it('em breve: convida a escrever para a CAPI', () => {
    flag.EM_BREVE = true
    render(<SejaOPrimeiro />)
    expect(screen.getByText('Seja o primeiro a se cadastrar')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Escrever para a CAPI' })).toHaveAttribute(
      'href',
      'mailto:suportecapitur@gmail.com',
    )
  })

  it('cadastro aberto: leva ao cadastro de guia', () => {
    flag.EM_BREVE = false
    render(<SejaOPrimeiro />)
    expect(screen.getByRole('link', { name: 'Quero me cadastrar' })).toHaveAttribute(
      'href',
      '/cadastro/guia',
    )
  })
})
