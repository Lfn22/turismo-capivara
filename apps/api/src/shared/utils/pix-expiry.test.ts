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
