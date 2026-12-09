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

export function bookingConfirmedEmailText({
  bookingId,
  customerName,
  packageName,
  guideName,
  startsAt,
  meetingPoint,
  manual = false,
}: BookingConfirmedEmailParams): string {
  const dateStr = startsAt.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })
  return `Olá, ${customerName}!

${manual ? 'Sua reserva foi confirmada e está garantida!' : 'Seu pagamento foi confirmado. Sua reserva está garantida!'}

Código da reserva: ${bookingId.slice(-6).toUpperCase()}
Passeio: ${packageName}
Guia: ${guideName}
Data e hora: ${dateStr}
${meetingPoint ? `Ponto de encontro: ${meetingPoint}` : ''}
Qualquer dúvida, entre em contato conosco.

— Equipe CAPI`
}
