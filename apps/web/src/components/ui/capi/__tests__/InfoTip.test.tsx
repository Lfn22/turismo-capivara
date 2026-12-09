import { fireEvent, render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { InfoTip } from '../InfoTip'
import { Input, Select } from '../Input'

describe('InfoTip', () => {
  it('começa fechado, com rótulo acessível', () => {
    render(<InfoTip label="Tamanho do grupo">Cada guia atende até 8 pessoas.</InfoTip>)
    const btn = screen.getByRole('button', { name: 'Mais informações sobre Tamanho do grupo' })
    expect(btn).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('Cada guia atende até 8 pessoas.')).not.toBeInTheDocument()
  })

  it('abre ao toque e liga o botão ao texto', () => {
    render(<InfoTip label="Tamanho do grupo">Cada guia atende até 8 pessoas.</InfoTip>)
    const btn = screen.getByRole('button')
    fireEvent.click(btn)
    expect(btn).toHaveAttribute('aria-expanded', 'true')
    const panel = screen.getByText('Cada guia atende até 8 pessoas.')
    expect(btn.getAttribute('aria-controls')).toBe(panel.id)
  })

  it('fecha ao tocar de novo, com Esc e ao tocar fora', () => {
    render(
      <div>
        <InfoTip label="X">Detalhe</InfoTip>
        <p>fora</p>
      </div>,
    )
    const btn = screen.getByRole('button')
    fireEvent.click(btn)
    fireEvent.click(btn)
    expect(screen.queryByText('Detalhe')).not.toBeInTheDocument()

    fireEvent.click(btn)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByText('Detalhe')).not.toBeInTheDocument()

    fireEvent.click(btn)
    fireEvent.pointerDown(screen.getByText('fora'))
    expect(screen.queryByText('Detalhe')).not.toBeInTheDocument()
  })

  it('é botão comum: não envia formulário', () => {
    render(
      <form>
        <InfoTip label="X">Detalhe</InfoTip>
      </form>,
    )
    expect(screen.getByRole('button')).toHaveAttribute('type', 'button')
  })
})

describe('campos com info', () => {
  it('Input mostra o (i) fora do <label>: tocar não foca o campo', () => {
    render(<Input label="Valor do grupo (R$)" info="Preço total do passeio." />)
    const btn = screen.getByRole('button', { name: 'Mais informações sobre Valor do grupo (R$)' })
    expect(btn.closest('label')).toBeNull()
    fireEvent.click(btn)
    expect(screen.getByText('Preço total do passeio.')).toBeInTheDocument()
    expect(screen.getByLabelText('Valor do grupo (R$)')).not.toHaveFocus()
  })

  it('Select aceita info', () => {
    render(
      <Select label="Tamanho do grupo" info="Cada guia atende até 8 pessoas.">
        <option value="1">Até 8 pessoas (1 guia)</option>
      </Select>,
    )
    expect(
      screen.getByRole('button', { name: 'Mais informações sobre Tamanho do grupo' }),
    ).toBeInTheDocument()
  })

  it('sem info, nenhum botão extra', () => {
    render(<Input label="Nome" />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
