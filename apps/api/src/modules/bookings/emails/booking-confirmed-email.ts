import { renderEmail, type RenderedEmail } from '../../../shared/email-layout'

export const bookingConfirmedSubject = 'Reserva confirmada — CAPI'

interface BookingConfirmedEmailParams {
  bookingId: string
  customerName: string
  packageName: string
  guideName: string
  startsAt: Date
  meetingPoint: string | null
  /** Confirmada pela agência/guia no painel (sem pagamento pelo site) */
  manual?: boolean
}

export function bookingConfirmedEmail({
  bookingId,
  customerName,
  packageName,
  guideName,
  startsAt,
  meetingPoint,
  manual = false,
}: BookingConfirmedEmailParams): RenderedEmail {
  const dateStr = startsAt.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })
  const lead = manual
    ? 'Sua reserva foi confirmada e está garantida!'
    : 'Seu pagamento foi confirmado. Sua reserva está garantida!'
  return renderEmail({
    tag: 'RESERVA',
    preheader: `${packageName} · ${dateStr}`,
    title: 'Reserva confirmada',
    intro: `Olá, ${customerName}! ${lead}`,
    details: [
      ['Código da reserva', bookingId.slice(-6).toUpperCase()],
      ['Passeio', packageName],
      ['Guia', guideName],
      ['Data e hora', dateStr],
      ['Ponto de encontro', meetingPoint],
    ],
    reason: 'Você recebeu este e-mail porque fez uma reserva no CAPI.',
  })
}
