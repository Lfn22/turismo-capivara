import type { FastifyBaseLogger } from 'fastify'
import prisma from '../../database'
import { getEmailFrom, getResend } from '../../shared/email'
import { renderEmail } from '../../shared/email-layout'
import { webUrl } from '../../shared/web-url'
import { notify } from './notifications.service'

// PIX fixo: só o SUPER_ADMIN vê o extrato, confirma o pagamento e devolve o dinheiro
type Log = Pick<FastifyBaseLogger, 'warn'>

const PAYMENTS_LINK = '/super-admin/pagamentos'
const FAIL_MSG = '[notif] Falha ao avisar o super-admin sobre PIX fixo'

const brl = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\s/g, ' ')

async function loadBooking(bookingId: string) {
  return prisma.booking.findUnique({
    where: { id: bookingId },
    select: {
      id: true,
      code: true,
      amount: true,
      customerName: true,
      customerEmail: true,
      customerPhone: true,
      slot: { select: { package: { select: { name: true } } } },
    },
  })
}

/** Aviso no app e e-mail imediato para cada SUPER_ADMIN (o resumo diário chegaria tarde). */
async function warnSuperAdmins(
  log: Log,
  content: {
    type: string
    title: string
    body: string
    intro: string
    details: [string, string][]
  },
) {
  const admins = await prisma.user.findMany({
    where: { role: 'SUPER_ADMIN' },
    select: { id: true, email: true },
  })
  await notify({
    userIds: admins.map((a) => a.id),
    type: content.type,
    title: content.title,
    body: content.body,
    link: PAYMENTS_LINK,
  })

  const resend = getResend()
  if (!resend) return
  const mail = renderEmail({
    tag: 'RESERVA',
    preheader: content.body,
    title: content.title,
    intro: content.intro,
    details: content.details,
    button: { label: 'Abrir pagamentos', url: `${webUrl()}${PAYMENTS_LINK}` },
    reason: 'Aviso interno do CAPI.',
    internal: true,
  })
  for (const admin of admins) {
    await resend.emails
      .send({
        from: getEmailFrom(),
        to: [admin.email],
        subject: `${content.title} — CAPI`,
        ...mail,
      })
      .then((res) => {
        if (res.error) log.warn({ err: res.error }, '[email] Provedor recusou o envio')
      })
      .catch((err: unknown) => log.warn({ err }, '[email] Falha ao enviar e-mail'))
  }
}

/** Reserva nova de PIX fixo: o super-admin precisa conferir o extrato e confirmar. Nunca lança. */
export async function notifyPixFixoPending(log: Log, bookingId: string): Promise<void> {
  try {
    const booking = await loadBooking(bookingId)
    if (!booking) return
    const amount = brl(Number(booking.amount ?? 0))
    const packageName = booking.slot.package.name
    await warnSuperAdmins(log, {
      type: 'payment.pix-fixo-pending',
      title: 'Novo PIX aguardando confirmação',
      body: `${amount} · ${packageName} · ${booking.customerName}`,
      intro:
        'Uma reserva nova espera pagamento pelo PIX fixo. Quando o valor aparecer no extrato, confirme a reserva.',
      details: [
        ['Valor', amount],
        ['Roteiro', packageName],
        ['Turista', booking.customerName],
        ['Código da reserva', (booking.code ?? booking.id.slice(-6)).toUpperCase()],
      ],
    })
  } catch (err) {
    log.warn({ err, bookingId }, FAIL_MSG)
  }
}

/**
 * Reserva paga fora do Mercado Pago foi cancelada: não há estorno automático, o super-admin
 * devolve por PIX. `refundAmount` ausente = valor total. Valor zero não gera aviso. Nunca lança.
 */
export async function notifyManualRefund(
  log: Log,
  bookingId: string,
  refundAmount?: number,
): Promise<void> {
  try {
    const booking = await loadBooking(bookingId)
    if (!booking) return
    const value = refundAmount ?? (booking.amount == null ? 0 : Number(booking.amount))
    if (!(value > 0)) return
    const amount = brl(value)
    const code = (booking.code ?? booking.id.slice(-6)).toUpperCase()
    await warnSuperAdmins(log, {
      type: 'payment.manual-refund',
      title: 'Reembolso manual pendente',
      body: `${amount} · reserva ${code} · ${booking.customerName} · ${booking.customerEmail} · ${booking.customerPhone}`,
      intro: `A reserva ${code} foi cancelada e o pagamento não passou pelo Mercado Pago, então não há estorno automático. Devolva o valor ao turista por PIX.`,
      details: [
        ['Valor a devolver', amount],
        ['Código da reserva', code],
        ['Roteiro', booking.slot.package.name],
        ['Turista', booking.customerName],
        ['E-mail', booking.customerEmail],
        ['Telefone', booking.customerPhone],
      ],
    })
  } catch (err) {
    log.warn({ err, bookingId }, FAIL_MSG)
  }
}
