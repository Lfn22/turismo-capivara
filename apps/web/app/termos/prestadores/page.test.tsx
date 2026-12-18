import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import TermosPrestadoresPage from './page'

describe('TermosPrestadoresPage', () => {
  it('mostra a política de cancelamento com os percentuais vigentes', () => {
    render(<TermosPrestadoresPage />)

    const quadro = screen.getByRole('table', { name: /Quadro 1/ })
    const linhas = within(quadro)
      .getAllByRole('row')
      .slice(1)
      .map((linha) =>
        within(linha)
          .getAllByRole('cell')
          .map((c) => c.textContent),
      )

    expect(linhas).toEqual([
      [expect.stringMatching(/7 dias ou mais/), 'Não há', '100%'],
      [expect.stringMatching(/até 48 horas/), '50%', '50%'],
      [expect.stringMatching(/Menos de 48 horas/), '70%', '30%'],
    ])
  })

  it('não publica campos pendentes da minuta', () => {
    const { container } = render(<TermosPrestadoresPage />)

    expect(container.textContent).not.toMatch(/\[[^\]]+\]/)
    expect(container.textContent).not.toMatch(/minuta/i)
  })

  it('cada item do sumário aponta para uma cláusula existente', () => {
    const { container } = render(<TermosPrestadoresPage />)

    const links = within(screen.getByRole('navigation', { name: 'Sumário' })).getAllByRole('link')

    expect(links).toHaveLength(17)
    for (const link of links) {
      const alvo = link.getAttribute('href')!.slice(1)
      expect(container.querySelector(`[id="${alvo}"]`)).not.toBeNull()
    }
  })
})
