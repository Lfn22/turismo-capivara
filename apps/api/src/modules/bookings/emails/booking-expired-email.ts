import { renderEmail, type RenderedEmail } from '../../../shared/email-layout'
import { webUrl } from '../../../shared/web-url'

export const bookingExpiredSubject = 'Sua reserva expirou — CAPI'

interface BookingExpiredEmailParams {
  bookingId: string
  customerName: string
  packageName: string
  slug: string
}

export function bookingExpiredEmail({
  bookingId,
  customerName,
  packageName,
  slug,
}: BookingExpiredEmailParams): RenderedEmail {
  return renderEmail({
    tag: 'RESERVA',
    preheader: 'O prazo de pagamento terminou. Você pode reservar de novo.',
    title: 'Reserva expirada',
    intro: `Olá, ${customerName}! Infelizmente sua reserva expirou pois o pagamento não foi efetuado no prazo.`,
    details: [
      ['Código da reserva', bookingId.slice(-6).toUpperCase()],
      ['Passeio', packageName],
    ],
    button: { label: 'Fazer nova reserva', url: `${webUrl()}/${slug}` },
    reason: 'Você recebeu este e-mail porque fez uma reserva no CAPI.',
  })
}
