import { describe, it, expect } from 'vitest'
import { formatPersonName } from '../utils'

describe('formatPersonName', () => {
  it('converte nome em caixa alta para caixa de título com partículas minúsculas', () => {
    expect(formatPersonName('AUREMILIA DA COSTA')).toBe('Auremilia da Costa')
    expect(formatPersonName('JOÃO DOS SANTOS E SILVA')).toBe('João dos Santos e Silva')
  })

  it('mantém nome que já está em caixa mista', () => {
    expect(formatPersonName('Ana de Souza McAllister')).toBe('Ana de Souza McAllister')
  })

  it('partícula no início do nome fica maiúscula', () => {
    expect(formatPersonName('DA SILVA')).toBe('Da Silva')
  })

  it('normaliza espaços extras', () => {
    expect(formatPersonName('  MARIA   DE  LOURDES ')).toBe('Maria de Lourdes')
  })
})
