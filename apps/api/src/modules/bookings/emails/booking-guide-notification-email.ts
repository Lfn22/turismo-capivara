import { renderEmail, type RenderedEmail } from '../../../shared/email-layout'

export const bookingGuideNotificationSubject = 'Nova reserva recebida — CAPI'

interface BookingGuideNotificationParams {
  bookingId: string
  customerName: string
  pax: number
  packageName: string
  slotDate: Date
}

export function bookingGuideNotificationEmail({
  bookingId,
  customerName,
  pax,
  packageName,
  slotDate,
}: BookingGuideNotificationParams): RenderedEmail {
  const date = slotDate.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })
  return renderEmail({
    tag: 'RESERVA',
    preheader: `${customerName} reservou ${packageName}.`,
    title: 'Nova reserva recebida',
    intro: `${customerName} acabou de reservar um passeio com você.`,
    details: [
      ['Roteiro', packageName],
      ['Data', date],
      ['Cliente', customerName],
      ['Participantes', pax],
      ['Código da reserva', bookingId.slice(-6).toUpperCase()],
    ],
    paragraphs: ['O cliente já recebeu as instruções de pagamento via PIX.'],
    reason: 'Você recebeu este e-mail porque é guia deste roteiro no CAPI.',
  })
}
