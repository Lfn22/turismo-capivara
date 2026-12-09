import { FastifyInstance } from 'fastify'
import { authenticate } from '../../shared/middlewares/authenticate'
import { authorize } from '../../shared/middlewares/authorize'
import { AppError } from '../../shared/errors/AppError'
import prisma from '../../database'
import { anonymizeUser, ownBookings } from './anonymize-user'

export async function usersRoutes(app: FastifyInstance) {
  // GET /tenants/:slug/users/me/export — LGPD direito de acesso (Art. 18, II)
  app.get(
    '/tenants/:slug/users/me/export',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const userId = request.user.sub

      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          cpf: true,
          photoUrl: true,
          createdAt: true,
        },
      })
      if (!user) throw new AppError('Usuário não encontrado', 404)

      const [bookings, favorites, reviews] = await Promise.all([
        prisma.booking.findMany({
          where: ownBookings(user.id),
          select: {
            id: true,
            code: true,
            status: true,
            pax: true,
            customerName: true,
            customerEmail: true,
            customerPhone: true,
            createdAt: true,
            tenant: { select: { name: true, slug: true } },
            slot: { select: { startsAt: true, package: { select: { name: true } } } },
          },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.favorite.findMany({
          where: { userId },
          select: {
            id: true,
            createdAt: true,
            package: { select: { name: true } },
            destination: { select: { title: true } },
          },
        }),
        prisma.review.findMany({
          where: { booking: ownBookings(user.id) },
          select: { id: true, rating: true, comment: true, customerName: true, createdAt: true },
        }),
      ])

      return reply.status(200).send({ user, bookings, favorites, reviews })
    },
  )

  // DELETE /tenants/:slug/users/me — LGPD eliminação/anonimização (Art. 18, VI)
  // Só turista: guia/agência saindo exige cancelar e estornar as datas futuras (exclusão pela equipe)
  app.delete(
    '/tenants/:slug/users/me',
    { preHandler: [authenticate, authorize(['CLIENTE'])] },
    async (request, reply) => {
      const userId = request.user.sub

      const existing = await prisma.user.findUnique({
        where: { id: userId },
        select: { email: true },
      })
      if (!existing) throw new AppError('Usuário não encontrado', 404)

      await anonymizeUser(userId)

      return reply.status(204).send()
    },
  )
}
