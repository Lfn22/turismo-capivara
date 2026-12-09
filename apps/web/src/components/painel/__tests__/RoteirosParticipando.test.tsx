import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import RoteirosParticipando from '../RoteirosParticipando'

const pkg = {
  id: 'p-y',
  name: 'Trilha do Y',
  photo: null,
  tenantName: 'Agência Y',
  destinationTitle: 'Serra',
}

describe('RoteirosParticipando', () => {
  it('lista os roteiros com a agência dona e o atalho para a agenda', () => {
    render(<RoteirosParticipando slug="agencia-x" packages={[pkg]} />)
    expect(
      screen.getByRole('heading', { name: 'Roteiros em que você participa' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Trilha do Y')).toBeInTheDocument()
    expect(screen.getByText('Agência Y · Serra')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Abrir horários/ })).toHaveAttribute(
      'href',
      '/agencia-x/painel/disponibilidade',
    )
  })

  it('sem roteiros não mostra a seção', () => {
    const { container } = render(<RoteirosParticipando slug="agencia-x" packages={[]} />)
    expect(container).toBeEmptyDOMElement()
  })
})
