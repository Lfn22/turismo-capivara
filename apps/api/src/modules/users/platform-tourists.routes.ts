import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import prisma from '../../database'
import { AppError } from '../../shared/errors/AppError'
import { authenticate } from '../../shared/middlewares/authenticate'
import { authorize } from '../../shared/middlewares/authorize'
import { parseParams, parseQuery } from '../../shared/utils/zod-error'
import { auditLog } from '../../shared/audit'
import { clientIp } from '../../shared/utils/client-ip'
import { anonymizeUser } from './anonymize-user'

const listQuerySchema = z.object({
  q: z.string().trim().max(100, { message: 'Busca deve ter no máximo 100 caracteres' }).optional(),
})

const userIdParamsSchema = z.object({
  userId: z.string().min(1, { message: 'ID do turista obrigatório' }),
})

export async function platformTouristsRoutes(app: FastifyInstance) {
  const staff = [authenticate, authorize(['SUPER_ADMIN'])]

  // GET /platform/tourists?q= — equipe: busca contas de turista por nome ou e-mail
  app.get('/platform/tourists', { preHandler: staff }, async (request, reply) => {
    const { data: query, error } = parseQuery(listQuerySchema, request.query, reply)
    if (error) return

    const q = query!.q
    const tourists = await prisma.user.findMany({
      where: {
        role: 'CLIENTE',
        // Contas excluídas (anonimizadas) não aparecem
        NOT: { email: { endsWith: '@anonimo.invalid' } },
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' as const } },
                { email: { contains: q, mode: 'insensitive' as const } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: { id: true, name: true, email: true, createdAt: true },
    })

    return reply.status(200).send({ tourists })
  })

  // DELETE /platform/tourists/:userId — equipe exclui a conta (LGPD: anonimiza, como a autoexclusão)
  app.delete('/platform/tourists/:userId', { preHandler: staff }, async (request, reply) => {
    const { data: params, error } = parseParams(userIdParamsSchema, request.params, reply)
    if (error) return
    const actor = request.user as { sub: string }

    const user = await prisma.user.findUnique({
      where: { id: params!.userId },
      select: { id: true, email: true, role: true },
    })
    if (!user || user.role !== 'CLIENTE') throw new AppError('Turista não encontrado', 404)

    await anonymizeUser(user.id)

    auditLog(prisma, {
      actorType: 'USER',
      action: 'tourist.removed',
      targetType: 'USER',
      targetId: user.id,
      ipAddress: clientIp(request),
      metadata: { actorUserId: actor.sub },
    })

    return reply.status(200).send({ message: 'Turista excluído' })
  })
}
