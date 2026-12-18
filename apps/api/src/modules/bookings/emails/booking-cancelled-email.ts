import { renderEmail, type RenderedEmail } from '../../../shared/email-layout'

interface BookingCancelledEmailParams {
  customerName: string
  packageName: string
  startsAt: Date
}

const REASON = 'Você recebeu este e-mail porque fez uma reserva no CAPI.'

const brl = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

/** Cancelamento feito pelo turista; `refund` presente quando a reserva estava paga. */
export function bookingCancelledEmail({
  customerName,
  packageName,
  startsAt,
  refund,
}: BookingCancelledEmailParams & {
  refund?: { percent: number; amount: number }
}): RenderedEmail {
  const dateStr = startsAt.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })
  const notice = !refund
    ? undefined
    : refund.percent === 100
      ? `O valor pago (${brl(refund.amount)}) será estornado integralmente para o PIX de origem.`
      : `Conforme a política de cancelamento, o reembolso é de ${refund.percent}% do valor pago: ${brl(refund.amount)} serão estornados para o PIX de origem.`
  return renderEmail({
    tag: 'RESERVA',
    preheader: `Cancelamento de ${packageName} confirmado.`,
    title: 'Cancelamento confirmado',
    intro: `Olá, ${customerName}! Seu cancelamento foi confirmado com sucesso.`,
    details: [
      ['Passeio', packageName],
      ['Data e hora', dateStr],
    ],
    ...(notice ? { notice } : {}),
    paragraphs: ['Se tiver dúvidas ou quiser reagendar, entre em contato conosco.'],
    reason: REASON,
  })
}

interface BookingCancelledByOperatorParams extends BookingCancelledEmailParams {
  refunded: boolean
}

/** Cancelamento feito pela operadora (roteiro arquivado/despublicado, guia saiu). */
export function bookingCancelledByOperatorEmail({
  customerName,
  packageName,
  startsAt,
  refunded,
}: BookingCancelledByOperatorParams): RenderedEmail {
  const dateStr = startsAt.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })
  const money = refunded
    ? 'O valor pago foi estornado integralmente para a sua forma de pagamento.'
    : 'Nenhuma cobrança foi feita — o PIX pendente foi cancelado.'
  return renderEmail({
    tag: 'RESERVA',
    preheader: `A agência cancelou ${packageName}.`,
    title: 'Reserva cancelada',
    intro: `Olá, ${customerName}! Infelizmente a agência cancelou o passeio abaixo e sua reserva foi cancelada.`,
    details: [
      ['Passeio', packageName],
      ['Data e hora', dateStr],
    ],
    notice: money,
    paragraphs: ['Se quiser reagendar, entre em contato com a agência.'],
    reason: REASON,
  })
}
