import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, beforeAll } from 'vitest'
import PaginatedGrid from '../PaginatedGrid'

beforeAll(() => {
  Element.prototype.scrollIntoView = () => {}
})

const items = (n: number) =>
  Array.from({ length: n }, (_, i) => <div key={i}>{`Roteiro ${i + 1}`}</div>)

describe('PaginatedGrid', () => {
  it('mostra só 4 itens por página', () => {
    render(<PaginatedGrid>{items(10)}</PaginatedGrid>)
    expect(screen.getByText('Roteiro 4')).toBeTruthy()
    expect(screen.queryByText('Roteiro 5')).toBeNull()
    expect(screen.getByRole('button', { name: 'Página 3' })).toBeTruthy()
  })

  it('navega para a próxima página e para um número', () => {
    render(<PaginatedGrid>{items(10)}</PaginatedGrid>)
    fireEvent.click(screen.getByRole('button', { name: 'Próxima página' }))
    expect(screen.getByText('Roteiro 5')).toBeTruthy()
    expect(screen.queryByText('Roteiro 1')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Página 3' }))
    expect(screen.getByText('Roteiro 10')).toBeTruthy()
    expect(
      (screen.getByRole('button', { name: 'Próxima página' }) as HTMLButtonElement).disabled,
    ).toBe(true)
  })

  it('sem navegação quando cabe em uma página', () => {
    render(<PaginatedGrid>{items(4)}</PaginatedGrid>)
    expect(screen.queryByRole('navigation')).toBeNull()
  })
})
