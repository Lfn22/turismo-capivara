import { FastifyInstance } from 'fastify'
import prisma from '../../../database'
import { AppError } from '../../../shared/errors/AppError'
import { selfServiceBodySchema, type SelfServiceBody } from '../bookings.schemas'
import { clientIp } from '../../../shared/utils/client-ip'
import { touristRefundPercent } from '../refund-policy'
import { isPixFixo } from '../../../shared/pix-static'

export async function selfServiceRoute(app: FastifyInstance) {
  // POST /tenants/:slug/bookings/lookup — public, no JWT
  app.post<{ Params: { slug: string }; Body: SelfServiceBody }>(
    '/tenants/:slug/bookings/lookup',
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: '15 minutes',
          keyGenerator: (req) => `lookup:ip:${clientIp(req)}`,
        },
      },
    },
    async (request, reply) => {
      const parsed = selfServiceBodySchema.safeParse(request.body)
      if (!parsed.success) {
        return reply
          .status(400)
          .send({ message: parsed.error.issues[0]?.message ?? 'Dados inválidos' })
      }
      const { slug } = request.params
      const { email, code } = parsed.data

      const tenant = await prisma.tenant.findUnique({ where: { slug } })
      if (!tenant) throw new AppError('Tenant não encontrado', 404)

      const normalizedEmail = email.trim().toLowerCase()

      const booking = await prisma.booking.findFirst({
        where: {
          code: code.toLowerCase(),
          tenantId: tenant.id,
        },
        include: {
          slot: {
            select: {
              startsAt: true,
              package: { select: { name: true, description: true } },
            },
          },
        },
      })

      // Opaque error — never reveal which field failed (D-13)
      if (!booking || booking.customerEmail.toLowerCase() !== normalizedEmail) {
        throw new AppError('Reserva não encontrada ou dados inválidos', 404)
      }

      return reply.status(200).send({
        id: booking.id,
        status: booking.status,
        customerName: booking.customerName,
        pax: booking.pax,
        guides: booking.guides,
        isPrivate: booking.isPrivate,
        amount: booking.amount == null ? null : Number(booking.amount),
        // Quanto volta se o turista cancelar agora (só reserva paga; a tela avisa antes)
        cancelRefundPercent:
          booking.status === 'CONFIRMED' && booking.paymentId && booking.amount != null
            ? touristRefundPercent(booking.confirmedAt ?? booking.createdAt, booking.slot.startsAt)
            : null,
        qrCode: booking.qrCode ?? null,
        paymentUrl: booking.paymentUrl ?? null,
        pixFixo: isPixFixo(booking),
        expiresAt: booking.expiresAt ?? null,
        tenantWhatsapp: tenant.whatsapp ?? null,
        slot: {
          startsAt: booking.slot.startsAt,
          packageName: booking.slot.package.name,
        },
      })
    },
  )
}
