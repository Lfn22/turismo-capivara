import { FastifyInstance, FastifyBaseLogger } from 'fastify'
import { z } from 'zod'
import { parseParams, parseQuery } from '../../../shared/utils/zod-error'
import { paginationQuerySchema, paginatedResponse } from '../../../shared/utils/pagination'
import prisma from '../../../database'
import { authenticate } from '../../../shared/middlewares/authenticate'
import { authorize, requireSuperAdmin } from '../../../shared/middlewares/authorize'
import { AppError } from '../../../shared/errors/AppError'
import { Sentry } from '../../../shared/sentry'
import { notifyBookingEvent } from '../../notifications/booking-events'
import { isPlatformStaff } from '../../../shared/auth/roles'
import { cancelBooking } from '../cancel-booking'
import { isPixFixo } from '../../../shared/pix-static'
import { clientIp } from '../../../shared/utils/client-ip'
import { cancelPixPayment, getPaymentStatus } from '../../../services/payment.service'
import { auditLog } from '../../../shared/audit'
import { isBookingGuide } from '../../../shared/auth/slot-access'
import { getResend, getEmailFrom } from '../../../shared/email'
import type { RenderedEmail } from '../../../shared/email-layout'
import { bookingCancelledByOperatorEmail } from '../emails/booking-cancelled-email'
import { bookingConfirmedEmail, bookingConfirmedSubject } from '../emails/booking-confirmed-email'

const slugParamsSchema = z.object({
  slug: z.string().min(1, { message: 'Slug obrigatório' }),
})

const slugAndIdParamsSchema = z.object({
  slug: z.string().min(1, { message: 'Slug obrigatório' }),
  id: z.string().min(1, { message: 'ID obrigatório' }),
})

/** E-mail ao turista sem bloquear a resposta; o Resend devolve { error } em vez de lançar. */
function sendCustomerEmail(
  log: FastifyBaseLogger,
  bookingId: string,
  to: string,
  mail: { subject: string } & RenderedEmail,
) {
  const resend = getResend()
  if (!resend) return
  resend.emails
    .send({ from: getEmailFrom(), to: [to], ...mail })
    .then((res) => {
      if (res.error) log.warn({ err: res.error, bookingId }, '[email] Provedor recusou o envio')
    })
    .catch((err: unknown) => log.warn({ err, bookingId }, '[email] Falha ao enviar e-mail'))
}

export async function adminBookingsRoute(app: FastifyInstance) {
  // Público (sem JWT): usado pelo checkout, polling de status e confirmação do turista convidado.
  // Autorização = id (cuid, não enumerável) + e-mail do cliente; 404 opaco para ambos (D-08).
  app.get(
    '/tenants/:slug/bookings/:id',
    {
      config: {
        rateLimit: {
          max: 240,
          timeWindow: '15 minutes',
          keyGenerator: (req) =>
            `booking-get:ip:${clientIp(req)}:${(req.params as { id?: string }).id ?? ''}`,
        },
      },
    },
    async (request, reply) => {
      const { data: params, error: paramsError } = parseParams(
        slugAndIdParamsSchema,
        request.params,
        reply,
      )
      if (paramsError) return

      const { data: query, error: queryError } = parseQuery(
        z.object({ email: z.string().email({ message: 'Email inválido' }) }),
        request.query,
        reply,
      )
      if (queryError) return

      const { slug, id } = params
      const { email } = query

      const tenant = await prisma.tenant.findUnique({ where: { slug } })
      if (!tenant) {
        throw new AppError('Tenant não encontrado', 404)
      }

      const booking = await prisma.booking.findFirst({
        where: { id, tenantId: tenant.id },
        include: {
          slot: {
            select: {
              startsAt: true,
              package: { select: { name: true } },
            },
          },
        },
      })

      // Return 404 for both "not found" and "email mismatch" to prevent enumeration (D-08)
      if (!booking || booking.customerEmail.toLowerCase() !== email.toLowerCase()) {
        throw new AppError('Reserva não encontrada', 404)
      }

      // Rota pública: nunca devolver token de cancelamento nem dados sensíveis
      const { customerCpfHash, customerPhone, cancelToken, idempotencyKey, ...safeBooking } =
        booking
      return {
        ...safeBooking,
        amount: safeBooking.amount == null ? null : Number(safeBooking.amount),
        pixFixo: isPixFixo(booking),
      }
    },
  )

  app.patch(
    '/tenants/:slug/bookings/:id/cancel',
    {
      preHandler: [authenticate, authorize(['ADMIN', 'PLATFORM_ADMIN', 'CONDUTOR', 'SUPER_ADMIN'])],
      // Guia de outro tenant responde pelas reservas dos horários dele
      config: { allowCrossTenantGuide: true },
    },
    async (request, reply) => {
      const { data: params, error: paramsError } = parseParams(
        slugAndIdParamsSchema,
        request.params,
        reply,
      )
      if (paramsError) return
      const { slug, id } = params

      Sentry.setTag('module', 'bookings')
      Sentry.setTag('tenant', slug)
      Sentry.setTag('action', 'admin-cancel')

      const tenant = await prisma.tenant.findUnique({
        where: { slug },
      })

      if (!tenant) {
        throw new AppError('Tenant não encontrado', 404)
      }

      const booking = await prisma.booking.findFirst({
        where: { id, tenantId: tenant.id },
        include: {
          slot: {
            include: {
              package: {
                select: { conductorId: true, name: true, conductor: { select: { name: true } } },
              },
            },
          },
        },
      })

      if (!booking) {
        throw new AppError('Reserva não encontrada', 404)
      }

      const user = request.user as { sub: string; role: string; tenantId: string }
      if (user.role === 'CONDUTOR') {
        // Guia do horário, de qualquer tenant (ver isBookingGuide)
        if (!booking.slot || !(await isBookingGuide(user, booking.slot))) {
          throw new AppError('Acesso negado', 403)
        }
      } else if (!isPlatformStaff(user.role) && booking.tenantId !== user.tenantId) {
        throw new AppError('Acesso negado', 403)
      }

      if (booking.status === 'CANCELLED') {
        throw new AppError('Reserva já cancelada', 400)
      }

      if (!['PENDING', 'CONFIRMED'].includes(booking.status)) {
        throw new AppError('Reserva não pode ser cancelada neste status', 400)
      }

      // Passeio já iniciado: o serviço foi prestado — sem cancelamento nem estorno (igual ao turista)
      if (booking.slot && booking.slot.startsAt.getTime() <= Date.now()) {
        throw new AppError('Cancelamento não permitido — o passeio já começou', 422)
      }

      // Estorno (CONFIRMED) / cancelamento do PIX (PENDING) + cancelamento atômico
      await cancelBooking(booking, request.log)

      void notifyBookingEvent(app.log, booking.id, 'cancelled').catch(() => {})
      if (booking.slot) {
        sendCustomerEmail(request.log, booking.id, booking.customerEmail, {
          subject: 'Sua reserva foi cancelada — CAPI',
          ...bookingCancelledByOperatorEmail({
            customerName: booking.customerName,
            packageName: booking.slot.package.name,
            startsAt: booking.slot.startsAt,
            refunded: booking.status === 'CONFIRMED' && !!booking.paymentId,
          }),
        })
      }

      // Allowlist explícita — nunca CPF, telefone ou tokens
      return {
        id: booking.id,
        code: booking.code,
        tenantId: booking.tenantId,
        slotId: booking.slotId,
        customerName: booking.customerName,
        customerEmail: booking.customerEmail,
        pax: booking.pax,
        status: 'CANCELLED',
      }
    },
  )

  app.patch(
    '/tenants/:slug/bookings/:id/confirm',
    {
      preHandler: [authenticate, authorize(['ADMIN', 'PLATFORM_ADMIN', 'CONDUTOR', 'SUPER_ADMIN'])],
      // Guia de outro tenant responde pelas reservas dos horários dele
      config: { allowCrossTenantGuide: true },
    },
    async (request, reply) => {
      const { data: params, error: paramsError } = parseParams(
        slugAndIdParamsSchema,
        request.params,
        reply,
      )
      if (paramsError) return
      const { slug, id } = params

      Sentry.setTag('module', 'bookings')
      Sentry.setTag('tenant', slug)
      Sentry.setTag('action', 'confirm')

      const tenant = await prisma.tenant.findUnique({
        where: { slug },
      })

      if (!tenant) {
        throw new AppError('Tenant não encontrado', 404)
      }

      const booking = await prisma.booking.findFirst({
        where: { id, tenantId: tenant.id },
        include: {
          slot: {
            include: {
              package: {
                select: { conductorId: true, name: true, conductor: { select: { name: true } } },
              },
            },
          },
        },
      })

      if (!booking) {
        throw new AppError('Reserva não encontrada', 404)
      }

      const user = request.user as { sub: string; role: string; tenantId: string }
      if (user.role === 'CONDUTOR') {
        // Guia do horário, de qualquer tenant (ver isBookingGuide)
        if (!booking.slot || !(await isBookingGuide(user, booking.slot))) {
          throw new AppError('Acesso negado', 403)
        }
      } else if (!isPlatformStaff(user.role) && booking.tenantId !== user.tenantId) {
        throw new AppError('Acesso negado', 403)
      }

      // PIX fixo: o dinheiro cai na conta da plataforma — só o super-admin vê o extrato
      if (isPixFixo(booking) && user.role !== 'SUPER_ADMIN') {
        throw new AppError('Pagamento por PIX fixo só pode ser confirmado pelo super-admin', 403)
      }

      if (booking.status !== 'PENDING') {
        throw new AppError('Apenas reservas pendentes podem ser confirmadas', 400)
      }

      // Cobrança PIX pendente: cancela no MP antes de confirmar, para o cliente não pagar
      // uma reserva já confirmada. Se o cancelamento falha mas o pagamento já foi aprovado,
      // confirma mantendo o paymentId (o estorno futuro depende dele).
      let previousPaymentId: string | null = null
      let paymentKept = false
      if (booking.paymentId) {
        try {
          await cancelPixPayment(booking.paymentId)
          previousPaymentId = booking.paymentId
        } catch (cancelErr) {
          let status: string | null = null
          try {
            status = await getPaymentStatus(booking.paymentId)
          } catch {
            // consulta falhou: tratado como "não aprovado"
          }
          if (status === 'cancelled' || status === 'rejected') {
            // PIX já encerrado no MP (ex.: expirou): nada a cancelar, segue limpando o paymentId
            previousPaymentId = booking.paymentId
          } else if (status !== 'approved') {
            request.log.error(
              { err: cancelErr, bookingId: id },
              'confirmação manual: falha ao cancelar PIX',
            )
            throw new AppError(
              'Não foi possível cancelar a cobrança PIX desta reserva. Tente novamente.',
              502,
            )
          } else {
            paymentKept = true
          }
        }
      }

      const confirmed = await prisma.booking.updateMany({
        where: { id, status: 'PENDING' },
        data: previousPaymentId
          ? // qrCode sai junto: sem ele a reserva não passa por PIX fixo pago na CAPI
            { status: 'CONFIRMED', paymentId: null, qrCode: null, confirmedAt: new Date() }
          : { status: 'CONFIRMED', confirmedAt: new Date() },
      })
      if (confirmed.count === 0) {
        if (previousPaymentId) {
          throw new AppError(
            'A reserva foi alterada por outra operação. Atualize e tente novamente.',
            409,
          )
        }
        throw new AppError('Apenas reservas pendentes podem ser confirmadas', 400)
      }

      auditLog(prisma, {
        actorType: 'USER',
        action: 'booking.confirmed_manually',
        targetType: 'BOOKING',
        targetId: id,
        ipAddress: clientIp(request),
        metadata: { tenantSlug: slug, actorId: user.sub, previousPaymentId, paymentKept },
      })

      const updated = await prisma.booking.findUniqueOrThrow({ where: { id } })

      void notifyBookingEvent(app.log, updated.id, 'confirmed').catch(() => {})
      if (booking.slot) {
        sendCustomerEmail(request.log, updated.id, updated.customerEmail, {
          subject: bookingConfirmedSubject,
          ...bookingConfirmedEmail({
            bookingId: updated.id,
            customerName: updated.customerName,
            packageName: booking.slot.package.name,
            guideName: booking.slot.package.conductor?.name ?? 'Guia',
            startsAt: booking.slot.startsAt,
            meetingPoint: null,
            // PIX mantido = pagamento aprovado no MP; senão foi confirmada sem pagar pelo site
            manual: !paymentKept,
          }),
        })
      }

      const { customerCpfHash, customerPhone, ...safeBooking } = updated
      return safeBooking
    },
  )

  app.get(
    '/tenants/:slug/bookings',
    {
      preHandler: [authenticate, authorize(['ADMIN', 'PLATFORM_ADMIN', 'SUPER_ADMIN'])],
    },
    async (request, reply) => {
      const { data: params, error: paramsError } = parseParams(
        slugParamsSchema,
        request.params,
        reply,
      )
      if (paramsError) return
      const { slug } = params

      const tenant = await prisma.tenant.findUnique({
        where: { slug },
      })

      if (!tenant) {
        throw new AppError('Tenant não encontrado', 404)
      }

      const { data: pagination, error: pgErr } = parseQuery(
        paginationQuerySchema,
        request.query,
        reply,
      )
      if (pgErr) return

      const bookings = await prisma.booking.findMany({
        where: { tenantId: tenant.id },
        take: pagination.limit + 1,
        ...(pagination.cursor ? { cursor: { id: pagination.cursor }, skip: 1 } : {}),
        select: {
          id: true,
          customerName: true,
          customerEmail: true,
          pax: true,
          guides: true,
          isPrivate: true,
          amount: true,
          status: true,
          paymentId: true,
          paymentUrl: true,
          // Só para calcular pixFixo; o código PIX não sai na lista
          qrCode: true,
          expiresAt: true,
          createdAt: true,
          slot: { include: { package: true } },
        },
        orderBy: { createdAt: 'desc' },
      })

      return reply.status(200).send(
        paginatedResponse(
          bookings.map(({ qrCode, ...b }) => ({
            ...b,
            amount: b.amount == null ? null : Number(b.amount),
            pixFixo: isPixFixo({ qrCode, paymentId: b.paymentId }),
          })),
          pagination.limit,
        ),
      )
    },
  )

  // Fila do super-admin: reservas PENDING de PIX fixo de todas as agências, para conferir
  // no extrato e confirmar (PATCH .../confirm). Nunca CPF nem tokens.
  app.get(
    '/admin/pix-bookings',
    // requireSuperAdmin: authorize(['SUPER_ADMIN']) também deixaria passar o PLATFORM_ADMIN
    { preHandler: [authenticate, requireSuperAdmin] },
    async () => {
      const rows = await prisma.booking.findMany({
        where: { status: 'PENDING', paymentId: null, qrCode: { not: null } },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          customerName: true,
          customerEmail: true,
          customerPhone: true,
          pax: true,
          amount: true,
          createdAt: true,
          expiresAt: true,
          tenant: { select: { slug: true } },
          slot: { select: { startsAt: true, package: { select: { name: true } } } },
        },
      })
      return {
        bookings: rows.map((b) => ({
          id: b.id,
          tenantSlug: b.tenant.slug,
          customerName: b.customerName,
          customerEmail: b.customerEmail,
          customerPhone: b.customerPhone || null,
          pax: b.pax,
          amount: Number(b.amount ?? 0),
          createdAt: b.createdAt,
          expiresAt: b.expiresAt,
          packageName: b.slot.package.name,
          slotStartsAt: b.slot.startsAt,
        })),
      }
    },
  )
}
