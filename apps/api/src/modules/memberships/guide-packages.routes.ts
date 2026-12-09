import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { Prisma } from '@prisma/client'
import prisma from '../../database'
import { AppError } from '../../shared/errors/AppError'
import { authenticate } from '../../shared/middlewares/authenticate'
import { authorize } from '../../shared/middlewares/authorize'
import { parseQuery } from '../../shared/utils/zod-error'
import { destinationNotArchived, tenantApproved } from '../packages/package-visibility'

const STATE = { PENDING: 'PENDING', REJECTED: 'REJECTED', ACCEPTED: 'IN', LEFT: 'NONE' } as const

const catalogQuerySchema = z.object({
  q: z.string().trim().max(80, { message: 'Busca muito longa' }).optional(),
  destination: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(24, { message: 'Máximo de 24 por página' })
    .default(12),
})

const packageSelect = {
  id: true,
  name: true,
  photos: true,
  active: true,
  publishedAt: true,
  price: true,
  extraGuidePrice: true,
  tenant: {
    select: { slug: true, name: true, destination: { select: { slug: true, title: true } } },
  },
  destination: { select: { slug: true, title: true } },
} satisfies Prisma.TourPackageSelect

type PackageRow = Prisma.TourPackageGetPayload<{ select: typeof packageSelect }>

/** Roteiro no ar para participação: mesma regra de slotAccess (shared/auth/slot-access). */
function liveFromOtherOwner(userId: string): Prisma.TourPackageWhereInput[] {
  return [
    { active: true, publishedAt: { not: null } },
    tenantApproved,
    destinationNotArchived,
    { OR: [{ conductorId: null }, { conductorId: { not: userId } }] },
  ]
}

function summary(p: PackageRow) {
  // O destino vem do roteiro ou da agência dona
  const destination = p.destination ?? p.tenant.destination
  return {
    id: p.id,
    name: p.name,
    photo: p.photos[0] ?? null,
    tenantSlug: p.tenant.slug,
    tenantName: p.tenant.name,
    destination,
  }
}

function status(p: PackageRow) {
  return !p.active ? 'HIDDEN' : p.publishedAt === null ? 'DRAFT' : 'PUBLISHED'
}

async function guideOf(userId: string) {
  const profile = await prisma.guideProfile.findUnique({
    where: { userId },
    select: { id: true },
  })
  if (!profile) throw new AppError('Guia não encontrado', 404)
  return profile
}

export async function guidePackagesRoutes(app: FastifyInstance) {
  // GET /guides/me/packages — roteiros em que o guia abre horários: os dele e os de outros
  // donos em que foi aceito (cada um com a agência dona, cujo slug vai nas rotas de horário)
  app.get(
    '/guides/me/packages',
    { preHandler: [authenticate, authorize(['CONDUTOR'])] },
    async (request, reply) => {
      const { sub } = request.user as { sub: string }
      const profile = await guideOf(sub)

      const [own, links] = await Promise.all([
        prisma.tourPackage.findMany({
          where: { conductorId: sub, active: true },
          orderBy: { createdAt: 'desc' },
          select: packageSelect,
        }),
        prisma.packageGuide.findMany({
          where: {
            guideId: profile.id,
            status: 'ACCEPTED',
            package: { AND: liveFromOtherOwner(sub) },
          },
          orderBy: { package: { name: 'asc' } },
          select: { package: { select: packageSelect } },
        }),
      ])

      const toItem = (p: PackageRow) => {
        const { destination, ...rest } = summary(p)
        return { ...rest, status: status(p), destinationTitle: destination?.title ?? null }
      }

      return reply.send({
        own: own.map(toItem),
        participating: links.map((l) => toItem(l.package)),
      })
    },
  )

  // GET /guides/me/package-catalog — roteiros de outros donos para pedir para participar,
  // paginado, com o estado do vínculo; preço só para guia aprovado
  app.get(
    '/guides/me/package-catalog',
    { preHandler: [authenticate, authorize(['CONDUTOR'])] },
    async (request, reply) => {
      const { data: query, error } = parseQuery(catalogQuerySchema, request.query, reply)
      if (error) return
      const { sub } = request.user as { sub: string }
      const profile = await guideOf(sub)

      const where: Prisma.TourPackageWhereInput = {
        AND: [
          ...liveFromOtherOwner(sub),
          ...(query!.q ? [{ name: { contains: query!.q, mode: 'insensitive' as const } }] : []),
          ...(query!.destination
            ? [
                {
                  OR: [
                    { destination: { slug: query!.destination } },
                    { destinationId: null, tenant: { destination: { slug: query!.destination } } },
                  ],
                },
              ]
            : []),
        ],
      }

      const [total, rows, user, destinations] = await Promise.all([
        prisma.tourPackage.count({ where }),
        prisma.tourPackage.findMany({
          where,
          orderBy: { name: 'asc' },
          skip: (query!.page - 1) * query!.pageSize,
          take: query!.pageSize,
          select: packageSelect,
        }),
        prisma.user.findUnique({ where: { id: sub }, select: { approvalStatus: true } }),
        prisma.destination.findMany({
          where: { active: true },
          orderBy: { title: 'asc' },
          select: { slug: true, title: true },
        }),
      ])

      const links = await prisma.packageGuide.findMany({
        where: { guideId: profile.id, packageId: { in: rows.map((r) => r.id) } },
        select: { packageId: true, status: true },
      })
      const stateOf = new Map(links.map((l) => [l.packageId, STATE[l.status]]))
      const approved = user?.approvalStatus === 'APPROVED'

      const items = rows.map((p) => {
        const { destination, ...rest } = summary(p)
        return {
          ...rest,
          destinationSlug: destination?.slug ?? null,
          destinationTitle: destination?.title ?? null,
          state: stateOf.get(p.id) ?? 'NONE',
          ...(approved
            ? {
                price: Number(p.price),
                extraGuidePrice: p.extraGuidePrice == null ? null : Number(p.extraGuidePrice),
              }
            : {}),
        }
      })

      return reply.send({
        // Não aprovado vê o catálogo mas ainda não pode pedir para participar
        approved,
        items,
        total,
        page: query!.page,
        pageSize: query!.pageSize,
        destinations,
      })
    },
  )
}
