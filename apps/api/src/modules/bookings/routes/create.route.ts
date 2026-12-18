import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { parseBody, parseParams } from '../../../shared/utils/zod-error'
import prisma from '../../../database'
import { AppError } from '../../../shared/errors/AppError'
import { getResend, getEmailFrom } from '../../../shared/email'
import { bookingCreatedEmail, bookingCreatedSubject } from '../emails/booking-created-email'
import {
  bookingGuideNotificationEmail,
  bookingGuideNotificationSubject,
} from '../emails/booking-guide-notification-email'
import { createBooking } from '../booking.service'
import { auditLog } from '../../../shared/audit.js'
import { bookingsCreatedCounter } from '../../../shared/metrics.js'
import { Sentry } from '../../../shared/sentry'
import { notifyBookingEvent } from '../../notifications/booking-events'
import { notifyPixFixoPending } from '../../notifications/payment-events'
import { isPixFixo } from '../../../shared/pix-static'
import { isValidCPF } from '../../../shared/utils/cpf'
import { clientIp } from '../../../shared/utils/client-ip'
import { pixExpiryMinutes } from '../../../shared/utils/pix-expiry'
import { preLancamento } from '../../../shared/utils/lancamento'

const createBookingBodySchema = z.object({
  slotId: z.string().min(1, { message: 'slotId obrigatório' }),
  customerName: z.string().min(1, { message: 'Nome do cliente obrigatório' }),
  customerEmail: z.string().email({ message: 'Email do cliente inválido' }),
  customerPhone: z.string().min(1, { message: 'Telefone do cliente obrigatório' }),
  customerCpf: z
    .string()
    .regex(/^\d{11}$/, { message: 'CPF deve conter 11 dígitos numéricos' })
    .refine(isValidCPF, { message: 'CPF inválido' }),
  pax: z
    .number()
    .int()
    .positive({ message: 'Número de participantes deve ser inteiro positivo' })
    .max(100, { message: 'Número de participantes não pode exceder 100' }),
  isPrivate: z.boolean().default(false),
})

const slugParamsSchema = z.object({
  slug: z.string().min(1, { message: 'Slug obrigatório' }),
})

/** Public shape of a booking on create — omits customerPhone and customerCpfHash. */
function bookingResponse(b: {
  id: string
  tenantId: string
  slotId: string
  customerName: string
  customerEmail: string
  pax: number
  guides: number
  isPrivate: boolean
  amount: unknown
  status: string
  paymentId: string | null
  paymentUrl: string | null
  expiresAt: Date | null
  createdAt: Date
  qrCode: string | null
}) {
  return {
    id: b.id,
    tenantId: b.tenantId,
    slotId: b.slotId,
    customerName: b.customerName,
    customerEmail: b.customerEmail,
    pax: b.pax,
    guides: b.guides,
    isPrivate: b.isPrivate,
    amount: b.amount == null ? null : Number(b.amount),
    status: b.status,
    paymentId: b.paymentId,
    paymentUrl: b.paymentUrl,
    expiresAt: b.expiresAt,
    createdAt: b.createdAt,
    qrCode: b.qrCode,
  }
}

export async function createBookingRoute(app: FastifyInstance) {
  app.post(
    '/tenants/:slug/bookings',
    {
      preHandler: [preLancamento('Reservas em breve')],
      config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const { data: params, error: paramsError } = parseParams(
        slugParamsSchema,
        request.params,
        reply,
      )
      if (paramsError) return

      const { data: body, error: bodyError } = parseBody(
        createBookingBodySchema,
        request.body,
        reply,
      )
      if (bodyError) return

      const { slug } = params

      Sentry.setTag('module', 'bookings')
      Sentry.setTag('tenant', slug)
      Sentry.setTag('action', 'create')

      const { slotId, customerName, customerEmail, customerPhone, customerCpf, pax, isPrivate } =
        body

      const expiryMinutes = pixExpiryMinutes()

      // JWT opcional: só turista (CLIENTE) logado vincula a reserva; token ruim segue como guest
      let userId: string | null = null
      try {
        await request.jwtVerify()
        const user = request.user as { sub: string; role: string }
        if (user.role === 'CLIENTE') userId = user.sub
      } catch {
        userId = null
      }

      const tenant = await prisma.tenant.findUnique({
        where: { slug },
      })

      if (!tenant) {
        throw new AppError('Tenant não encontrado', 404)
      }

      // Rate limit por email para prevenir abuso sem auth
      const recentBookings = await prisma.booking.count({
        where: {
          customerEmail: body.customerEmail,
          tenantId: tenant.id,
          createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) },
          status: { in: ['PENDING', 'CONFIRMED'] },
        },
      })

      if (recentBookings >= 3) {
        throw new AppError('Limite de reservas por hora atingido para este email', 429)
      }

      // DATA-02: Tenant approval gate — generic message per D-12 (do not expose real reason)
      if (tenant.approvalStatus !== 'APPROVED') {
        throw new AppError('Reservas indisponíveis no momento.', 403)
      }

      const idempotencyKey =
        (request.headers['idempotency-key'] as string | undefined)?.trim() || undefined

      // Fast path: a retry that already succeeded returns the same booking without work.
      // This is only an optimisation — the real guarantee is the unique constraint claimed
      // inside the booking transaction (C-3), which is what makes concurrent retries safe.
      // A mesma chave só devolve a reserva se for a MESMA reserva (slot, pax, e-mail);
      // reusar a chave para outra compra devolvia a reserva errada
      const sameRequest = (b: { slotId: string; pax: number; customerEmail: string }) =>
        b.slotId === slotId &&
        b.pax === pax &&
        b.customerEmail.toLowerCase() === customerEmail.toLowerCase()
      const replay = (
        b: Parameters<typeof bookingResponse>[0] & Parameters<typeof sameRequest>[0],
      ) => {
        if (!sameRequest(b)) {
          throw new AppError('Idempotency-Key já usada para outra reserva', 409)
        }
        return reply.status(200).send(bookingResponse(b))
      }

      if (idempotencyKey) {
        const existing = await prisma.booking.findUnique({
          where: { tenantId_idempotencyKey: { tenantId: tenant.id, idempotencyKey } },
        })
        if (existing && existing.tenantId === tenant.id) return replay(existing)
      }

      let result
      try {
        result = await createBooking({
          tenantId: tenant.id,
          tenantSlug: slug,
          slotId,
          customerName,
          customerEmail,
          customerPhone,
          cpf: customerCpf,
          pax,
          isPrivate,
          expiryMinutes,
          idempotencyKey,
          userId,
        })
      } catch (err) {
        // C-3: another request with the same Idempotency-Key won the race. Its transaction
        // committed; ours rolled back entirely (seats included). Return its booking.
        if (
          idempotencyKey &&
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === 'P2002'
        ) {
          const winner = await prisma.booking.findUnique({
            where: { tenantId_idempotencyKey: { tenantId: tenant.id, idempotencyKey } },
          })
          if (winner) return replay(winner)
        }
        throw err
      }

      const { booking, qrCode, conductorEmail, departureStartsAt, packageName } = result

      // NOTIF-01: Notify customer of pending booking with PIX details (fire-and-forget)
      const resend = getResend()
      if (resend) {
        resend.emails
          .send({
            from: getEmailFrom(),
            to: [customerEmail],
            subject: bookingCreatedSubject,
            ...bookingCreatedEmail({
              bookingId: booking.id,
              customerName,
              qrCode,
              paymentUrl: result.paymentUrl ?? '',
              expiresAt: booking.expiresAt ?? new Date(),
              cancelToken: booking.cancelToken,
              tenantSlug: slug,
            }),
          })
          .catch((emailErr: unknown) => {
            app.log.warn({ err: emailErr }, '[email] Failed to send booking-created email')
          })
      }

      // NOTIF-05: Notify guide of new booking (fire-and-forget)
      if (resend && conductorEmail) {
        resend.emails
          .send({
            from: getEmailFrom(),
            to: [conductorEmail],
            subject: bookingGuideNotificationSubject,
            ...bookingGuideNotificationEmail({
              bookingId: result.booking.id,
              customerName,
              pax,
              packageName,
              slotDate: departureStartsAt,
            }),
          })
          .catch((emailErr: unknown) => {
            app.log.warn({ err: emailErr }, '[email] Failed to send guide notification email')
          })
      }

      bookingsCreatedCounter.add(1, { tenant: slug })

      auditLog(prisma, {
        actorType: 'USER',
        action: 'booking.created',
        targetType: 'BOOKING',
        targetId: booking.id,
        ipAddress: clientIp(request),
        metadata: { tenantSlug: slug, pax: body.pax, slotId: body.slotId },
      })

      void notifyBookingEvent(app.log, booking.id, 'created').catch(() => {})
      // PIX fixo: só o super-admin confere o extrato e confirma
      if (isPixFixo(booking)) void notifyPixFixoPending(app.log, booking.id)

      return reply.status(201).send(bookingResponse(booking))
    },
  )
}
