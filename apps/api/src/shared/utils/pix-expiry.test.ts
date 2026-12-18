import { afterEach, describe, expect, it } from 'vitest'
import { MIN_PIX_EXPIRY_MINUTES, pixExpiryMinutes } from './pix-expiry'

describe('pixExpiryMinutes', () => {
  const original = process.env.BOOKING_EXPIRY_MINUTES

  afterEach(() => {
    if (original === undefined) delete process.env.BOOKING_EXPIRY_MINUTES
    else process.env.BOOKING_EXPIRY_MINUTES = original
  })

  it('mínimo é 31', () => {
    expect(MIN_PIX_EXPIRY_MINUTES).toBe(31)
  })

  it('sem a variável devolve 31', () => {
    delete process.env.BOOKING_EXPIRY_MINUTES
    expect(pixExpiryMinutes()).toBe(31)
  })

  it("'30' sobe para 31", () => {
    process.env.BOOKING_EXPIRY_MINUTES = '30'
    expect(pixExpiryMinutes()).toBe(31)
  })

  it("'45' é respeitado", () => {
    process.env.BOOKING_EXPIRY_MINUTES = '45'
    expect(pixExpiryMinutes()).toBe(45)
  })

  it("'abc' devolve 31", () => {
    process.env.BOOKING_EXPIRY_MINUTES = 'abc'
    expect(pixExpiryMinutes()).toBe(31)
  })
})

describe('pixExpiryMinutes — PAYMENT_MODE=pix_fixo', () => {
  const original = { mode: process.env.PAYMENT_MODE, expiry: process.env.BOOKING_EXPIRY_MINUTES }

  afterEach(() => {
    if (original.mode === undefined) delete process.env.PAYMENT_MODE
    else process.env.PAYMENT_MODE = original.mode
    if (original.expiry === undefined) delete process.env.BOOKING_EXPIRY_MINUTES
    else process.env.BOOKING_EXPIRY_MINUTES = original.expiry
  })

  it('sem BOOKING_EXPIRY_MINUTES segura a vaga por 12 horas (720 min)', () => {
    process.env.PAYMENT_MODE = 'pix_fixo'
    delete process.env.BOOKING_EXPIRY_MINUTES
    expect(pixExpiryMinutes()).toBe(720)
    process.env.BOOKING_EXPIRY_MINUTES = ''
    expect(pixExpiryMinutes()).toBe(720)
  })

  it('BOOKING_EXPIRY_MINUTES explícito continua valendo', () => {
    process.env.PAYMENT_MODE = 'pix_fixo'
    process.env.BOOKING_EXPIRY_MINUTES = '120'
    expect(pixExpiryMinutes()).toBe(120)
  })
})
