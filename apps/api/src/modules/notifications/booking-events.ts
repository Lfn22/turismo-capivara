import type { FastifyBaseLogger } from 'fastify'
import prisma from '../../database'
import { notify, tenantAdminIds } from './notifications.service'

export type BookingEventKind = 'created' | 'confirmed' | 'expired' | 'cancelled'

const dateFormatter = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

/** Notifica turista (se tiver conta) e equipe do roteiro. Nunca lança. */
export async function notifyBookingEvent(
  log: FastifyBaseLogger,
  bookingId: string,
  kind: BookingEventKind,
): Promise<void> {
  try {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      select: {
        userId: true,
        customerName: true,
        pax: true,
        tenantId: true,
        tenant: { select: { slug: true } },
        slot: {
          select: {
            startsAt: true,
            guide: {
              select: { user: { select: { id: true, tenant: { select: { slug: true } } } } },
            },
            package: { select: { name: true, conductorId: true } },
          },
        },
      },
    })
    if (!booking) return

    const packageName = booking.slot.package.name
    const date = dateFormatter.format(booking.slot.startsAt)
    const slug = booking.tenant.slug

    const content = {
      created: {
        title: 'Nova reserva',
        body: `${booking.customerName} · ${packageName} · ${booking.pax} pessoa(s)`,
      },
      confirmed: { title: 'Reserva confirmada', body: `${packageName} em ${date}` },
      expired: { title: 'Reserva expirada', body: `${packageName} — pagamento não concluído` },
      cancelled: { title: 'Reserva cancelada', body: `${packageName} em ${date}` },
    }[kind]
    const type = `booking.${kind}`

    if (booking.userId) {
      await notify({ userIds: [booking.userId], type, ...content, link: `/${slug}/minha-reserva` })
    }

    // A reserva é do guia do horário; sem guia (legado), do condutor do roteiro
    const guideUser = booking.slot.guide?.user
    const guideUserId = guideUser ? guideUser.id : booking.slot.package.conductorId
    // Guia participante de outra agência abre a reserva no painel da agência dele
    const guideSlug = guideUser?.tenant.slug ?? slug
    const notMe = (id: string | null): id is string => !!id && id !== booking.userId

    const adminIds = await tenantAdminIds(booking.tenantId)
    const staffIds = [...(guideSlug === slug ? [guideUserId] : []), ...adminIds].filter(notMe)
    await notify({ userIds: staffIds, type, ...content, link: `/${slug}/painel/reservas` })
    if (guideSlug !== slug && notMe(guideUserId)) {
      await notify({
        userIds: [guideUserId],
        type,
        ...content,
        link: `/${guideSlug}/painel/reservas`,
      })
    }
  } catch (err) {
    log.warn({ err, bookingId }, '[notif] Falha ao notificar evento de reserva')
  }
}
