import { renderEmail, type RenderedEmail } from '../../../shared/email-layout'
import { webUrl } from '../../../shared/web-url'

export const bookingCreatedSubject = 'Reserva recebida — CAPI'

interface BookingCreatedEmailParams {
  bookingId: string
  customerName: string
  qrCode: string
  paymentUrl: string
  expiresAt: Date
  cancelToken: string
  tenantSlug: string
}

export function bookingCreatedEmail({
  bookingId,
  customerName,
  qrCode,
  paymentUrl,
  expiresAt,
  cancelToken,
  tenantSlug,
}: BookingCreatedEmailParams): RenderedEmail {
  const deadline = expiresAt.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })
  const cancelUrl = `${webUrl()}/${tenantSlug}/minha-reserva/cancelar?token=${cancelToken}`
  // Mesmo código de 6 caracteres que a tela "Minha reserva" aceita
  const code = bookingId.slice(-6).toUpperCase()
  return renderEmail({
    tag: 'RESERVA',
    preheader: `Pague via PIX até ${deadline} para garantir sua vaga.`,
    title: 'Reserva recebida',
    intro: `Olá, ${customerName}! Sua reserva foi recebida com sucesso. Para confirmar, efetue o pagamento via PIX.`,
    details: [
      ['Código da reserva', code],
      ['Prazo para pagamento', deadline],
    ],
    paragraphs: ['Código PIX (copia e cola):', qrCode],
    notice: 'Após o prazo, a reserva será cancelada automaticamente.',
    ...(paymentUrl ? { button: { label: 'Pagar com PIX', url: paymentUrl } } : {}),
    secondaryLink: { label: 'Cancelar minha reserva (até 24h antes da partida)', url: cancelUrl },
    reason: 'Você recebeu este e-mail porque fez uma reserva no CAPI.',
  })
}
