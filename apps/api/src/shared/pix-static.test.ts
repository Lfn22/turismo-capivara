import { describe, expect, it } from 'vitest'
import { buildStaticPix, crc16, isPixFixo } from './pix-static'

describe('buildStaticPix', () => {
  it('reproduz exatamente o código gerado pelo banco do dono (referência)', () => {
    expect(
      buildStaticPix({
        key: 'joaoluis_macedo@hotmail.com',
        name: 'JOAO LUIS MACEDO',
        city: 'SAO RAIMUNDO NO',
        txid: '***',
      }),
    ).toBe(
      '00020126490014br.gov.bcb.pix0127joaoluis_macedo@hotmail.com5204000053039865802BR5916JOAO LUIS MACEDO6015SAO RAIMUNDO NO62070503***6304275D',
    )
  })

  it('com valor inclui o campo 54 com 2 casas e o CRC confere', () => {
    const code = buildStaticPix({
      key: 'joaoluis_macedo@hotmail.com',
      name: 'JOAO LUIS MACEDO',
      city: 'SAO RAIMUNDO NO',
      amount: 150.5,
      txid: 'abc123',
    })
    expect(code).toContain('53039865406150.505802BR')
    expect(code).toContain('62100506abc123')
    const body = code.slice(0, -4)
    expect(body.endsWith('6304')).toBe(true)
    expect(code.slice(-4)).toBe(crc16(body))
  })

  it('nome e cidade em maiúsculas, sem acento e truncados (25 e 15)', () => {
    const code = buildStaticPix({
      key: 'chave@exemplo.com',
      name: 'João Luís de Macêdo Ferreira Gomes',
      city: 'São Raimundo Nonato',
      txid: 'x',
    })
    expect(code).toContain('5925JOAO LUIS DE MACEDO FERRE')
    expect(code).toContain('6015SAO RAIMUNDO NO')
  })

  it('txid só com letras e números, até 25 caracteres', () => {
    const code = buildStaticPix({
      key: 'k',
      name: 'N',
      city: 'C',
      txid: 'ab-c_d!e' + 'x'.repeat(40),
    })
    expect(code).toContain(`62290525abcde${'x'.repeat(20)}`)
  })
})

describe('isPixFixo', () => {
  it('qrCode sem paymentId é PIX fixo', () => {
    expect(isPixFixo({ qrCode: '000201...', paymentId: null })).toBe(true)
    expect(isPixFixo({ qrCode: '000201...', paymentId: 'mp-1' })).toBe(false)
    expect(isPixFixo({ qrCode: null, paymentId: null })).toBe(false)
  })
})
