import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { LancamentoProvider } from '@/src/components/providers/LancamentoProvider'
import PackageCard from './PackageCard'

const base = {
  id: 'p1',
  name: 'Trilha da Serra',
  durationMinutes: 240,
  difficulty: 'EASY' as const,
  tags: [],
}

describe('PackageCard', () => {
  it('com preço mostra R$', () => {
    render(<PackageCard href="/x" package={{ ...base, priceFrom: 18000 }} />)
    expect(screen.getByText(/R\$/)).toBeInTheDocument()
  })

  it('sem priceFrom pré-lançamento mostra o texto e nenhum R$', () => {
    const { container } = render(
      <LancamentoProvider iso="2026-12-18T00:00:00-03:00" preLancamentoInicial={true}>
        <PackageCard href="/x" package={base} />
      </LancamentoProvider>,
    )
    expect(screen.getByText('Valores a partir de 18/12')).toBeInTheDocument()
    expect(container.textContent).not.toContain('R$')
    expect(container.textContent).not.toContain('NaN')
  })

  it('sem priceFrom e sem LANCAMENTO não mostra nada de preço', () => {
    const { container } = render(<PackageCard href="/x" package={base} />)
    expect(container.textContent).not.toContain('R$')
    expect(container.textContent).not.toContain('a partir de')
  })
})
