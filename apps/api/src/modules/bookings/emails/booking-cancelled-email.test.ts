import { describe, it, expect } from 'vitest'
import { bookingCancelledEmail, bookingCancelledByOperatorEmail } from './booking-cancelled-email'

const base = {
  customerName: 'Ana',
  packageName: 'Pedra Furada',
  startsAt: new Date('2025-12-20T08:00:00-03:00'),
}

describe('bookingCancelledEmail', () => {
  it('confirma o cancelamento com passeio e data, na moldura CAPI', () => {
    const r = bookingCancelledEmail(base)
    expect(r.text).toContain('Ana')
    expect(r.text).toContain('Passeio: Pedra Furada')
    expect(r.text).toContain('Data e hora:')
    expect(r.html).toContain('RESERVA')
    expect(r.html).toContain('Cancelamento confirmado')
    expect(r.replyTo).toBe('suportecapitur@gmail.com')
  })
})

describe('bookingCancelledByOperatorEmail', () => {
  it('com estorno, fala em valor estornado', () => {
    const r = bookingCancelledByOperatorEmail({ ...base, refunded: true })
    expect(r.text).toContain('estornado')
    expect(r.html).toContain('estornado')
  })

  it('sem estorno, diz que nenhuma cobrança foi feita', () => {
    const r = bookingCancelledByOperatorEmail({ ...base, refunded: false })
    expect(r.text).toContain('Nenhuma cobrança')
    expect(r.html).toContain('Pedra Furada')
  })
})
