import { describe, it, expect } from 'vitest'
import { touristRefundPercent, refundAmountFor } from './refund-policy'

const H = 60 * 60 * 1000
const D = 24 * H
const now = new Date('2026-12-20T12:00:00Z')
const ago = (ms: number) => new Date(now.getTime() - ms)
const ahead = (ms: number) => new Date(now.getTime() + ms)

describe('touristRefundPercent', () => {
  it('dentro dos 7 dias de arrependimento devolve 100%, mesmo a poucas horas do passeio', () => {
    expect(touristRefundPercent(ago(6 * D), ahead(3 * H), now)).toBe(100)
  })

  it.each([
    ['7 dias ou mais antes', 7 * D, 100],
    ['pouco menos de 7 dias antes', 7 * D - H, 50],
    ['exatamente 48h antes', 2 * D, 50],
    ['pouco menos de 48h antes', 2 * D - H, 30],
    ['1h antes', H, 30],
  ])('fora do arrependimento, %s → %i%%', (_, untilStart, expected) => {
    expect(touristRefundPercent(ago(8 * D), ahead(untilStart), now)).toBe(expected)
  })
})

describe('refundAmountFor', () => {
  it('calcula em centavos, sem erro de ponto flutuante', () => {
    expect(refundAmountFor(400, 30)).toBe(120)
    expect(refundAmountFor(150.5, 50)).toBe(75.25)
    expect(refundAmountFor(33.33, 30)).toBe(10)
  })
})
