import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

vi.mock('@/src/components/membership/PackageJoinButton', () => ({ default: () => null }))

import PackagesSection from './PackagesSection'

afterEach(() => cleanup())

const PKG = {
  id: 'p1',
  name: 'Trilha da Capivara',
  priceFrom: 330,
  difficulty: 'EASY',
  durationMinutes: 240,
  coverImageUrl: null,
  tenantSlug: 'capivara',
}

describe('PackagesSection', () => {
  it('"Ver todos os roteiros" leva a /explorar', () => {
    render(<PackagesSection packages={[PKG]} />)
    expect(screen.getByRole('link', { name: /Ver todos os roteiros/ })).toHaveAttribute(
      'href',
      '/explorar',
    )
  })

  it('mostra "Sem vagas" no card do roteiro sem data aberta', () => {
    render(<PackagesSection packages={[{ ...PKG, openSlotsCount: 0 }]} />)
    expect(screen.getByText('Sem vagas')).toHaveClass('capi-badge', 'capi-badge--neutral')
  })

  it('não mostra "Sem vagas" quando o roteiro tem data aberta', () => {
    render(<PackagesSection packages={[{ ...PKG, openSlotsCount: 2 }]} />)
    expect(screen.queryByText('Sem vagas')).not.toBeInTheDocument()
  })

  it('sem a contagem (antes do lançamento) não mostra "Sem vagas"', () => {
    render(<PackagesSection packages={[PKG]} />)
    expect(screen.queryByText('Sem vagas')).not.toBeInTheDocument()
  })

  it('mostra quem conduz, com a foto do guia quando houver', () => {
    render(
      <PackagesSection
        packages={[{ ...PKG, guideName: 'Guia Aceito', guidePhotoUrl: 'https://cdn/guia.jpg' }]}
      />,
    )
    expect(screen.getByText('com Guia Aceito')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Guia Aceito' })).toHaveAttribute(
      'src',
      'https://cdn/guia.jpg',
    )
  })

  it('sem guideName não mostra a linha do guia', () => {
    render(<PackagesSection packages={[PKG]} />)
    expect(screen.queryByText(/^com /)).not.toBeInTheDocument()
  })
})
