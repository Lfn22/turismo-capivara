import { describe, it, expect } from 'vitest'
import {
  bookingGuideNotificationSubject,
  bookingGuideNotificationEmail,
} from './booking-guide-notification-email'

describe('bookingGuideNotificationEmail', () => {
  it('assunto não muda', () => {
    expect(bookingGuideNotificationSubject).toBe('Nova reserva recebida — CAPI')
  })

  it('traz roteiro, cliente, participantes e código, na moldura CAPI', () => {
    const r = bookingGuideNotificationEmail({
      bookingId: 'booking-777',
      customerName: 'Ana',
      pax: 3,
      packageName: 'Pedra Furada',
      slotDate: new Date('2025-12-20T08:00:00-03:00'),
    })
    expect(r.text).toContain('Roteiro: Pedra Furada')
    expect(r.text).toContain('Cliente: Ana')
    expect(r.text).toContain('Participantes: 3')
    expect(r.text).toContain('Código da reserva: NG-777')
    expect(r.html).toContain('RESERVA')
    expect(r.html).toContain('Participantes')
  })
})
