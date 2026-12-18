import type { FastifyBaseLogger } from 'fastify'
import type { Prisma } from '@prisma/client'
import prisma from '../../database'
import { AppError } from '../../shared/errors/AppError'
import { getResend, getEmailFrom } from '../../shared/email'
import { notifyBookingEvent } from '../notifications/booking-events'
import { cancelBooking } from './cancel-booking'
import { bookingCancelledByOperatorEmail } from './emails/booking-cancelled-email'

/**
 * Cancela as datas futuras que casam com `where` e todas as reservas ativas delas — com
 * estorno das pagas (regra de negócio: arquivar/despublicar roteiro ou guia saindo cancela
 * e estorna tudo). Ordem:
 *  1. Lê as datas futuras OPEN/FULL, e as já CANCELLED que ainda têm reserva ativa
 *     (sobra de uma execução anterior interrompida).
 *  2. Fecha as OPEN/FULL primeiro — daqui em diante nenhuma reserva nova entra nelas.
 *  3. Só então lê as reservas ativas, o que pega também a criada em corrida antes do passo 2.
 *  4. Cancela cada uma; uma falha (estorno ou 409) é registrada e não interrompe as demais.
 *  5. Se ainda restar reserva ativa nessas datas, devolve 502: repetir a ação conclui.
 */
export async function cancelFutureSlots(
  where: Prisma.DepartureSlotWhereInput,
  log: Pick<FastifyBaseLogger, 'warn' | 'error'>,
): Promise<{ slotsCancelled: number; bookingsCancelled: number }> {
  const activeBooking: Prisma.BookingWhereInput = { status: { in: ['PENDING', 'CONFIRMED'] } }
  const slots = await prisma.departureSlot.findMany({
    where: {
      ...where,
      startsAt: { gt: new Date() },
      OR: [
        { status: { in: ['OPEN', 'FULL'] } },
        { status: 'CANCELLED', bookings: { some: activeBooking } },
      ],
    },
    select: { id: true, status: true, startsAt: true, package: { select: { name: true } } },
  })
  if (slots.length === 0) return { slotsCancelled: 0, bookingsCancelled: 0 }

  const slotIds = slots.map((s) => s.id)
  const openIds = slots.filter((s) => s.status === 'OPEN' || s.status === 'FULL').map((s) => s.id)
  let slotsCancelled = 0
  if (openIds.length > 0) {
    const { count } = await prisma.departureSlot.updateMany({
      where: { id: { in: openIds }, status: { in: ['OPEN', 'FULL'] } },
      data: { status: 'CANCELLED' },
    })
    slotsCancelled = count
  }

  const bookings = await prisma.booking.findMany({
    where: { slotId: { in: slotIds }, ...activeBooking },
    select: {
      id: true,
      status: true,
      slotId: true,
      pax: true,
      paymentId: true,
      qrCode: true,
      customerName: true,
      customerEmail: true,
    },
  })

  const slotById = new Map(slots.map((s) => [s.id, s]))
  let bookingsCancelled = 0
  for (const booking of bookings) {
    try {
      await cancelBooking(booking, log)
    } catch (err) {
      // Estorno falhou ou outra operação mudou a reserva (409): segue para a próxima;
      // a releitura no fim decide se ainda resta algo a cancelar
      log.warn({ err, bookingId: booking.id }, '[cancel-slots] Reserva não cancelada')
      continue
    }
    bookingsCancelled++
    void notifyBookingEvent(log as FastifyBaseLogger, booking.id, 'cancelled').catch(() => {})
    const slot = slotById.get(booking.slotId)!
    const resend = getResend()
    if (resend) {
      resend.emails
        .send({
          from: getEmailFrom(),
          to: [booking.customerEmail],
          subject: 'Sua reserva foi cancelada — CAPI',
          ...bookingCancelledByOperatorEmail({
            customerName: booking.customerName,
            packageName: slot.package.name,
            startsAt: slot.startsAt,
            refunded: booking.status === 'CONFIRMED' && !!booking.paymentId,
          }),
        })
        .catch((err: unknown) => {
          log.warn({ err, bookingId: booking.id }, '[cancel-slots] Falha ao enviar e-mail')
        })
    }
  }

  const remaining = await prisma.booking.count({
    where: { slotId: { in: slotIds }, ...activeBooking },
  })
  if (remaining > 0) {
    throw new AppError(
      `Não foi possível cancelar ${remaining} reserva(s). As demais foram canceladas; repita a ação para concluir.`,
      502,
    )
  }
  return { slotsCancelled, bookingsCancelled }
}
