import type { Prisma } from '@prisma/client'
import prisma from '../../database'
import { canEditPackage, type EditUser } from './edit-permissions'
import { destinationNotArchived, tenantApproved } from '../../modules/packages/package-visibility'

/**
 * Acesso aos horários de um roteiro. Separado de canEditPackage de propósito: o guia
 * participante abre os próprios horários, mas não edita o roteiro.
 * - manager: ADMIN do tenant dono ou equipe — todos os horários.
 * - guide: CONDUTOR dono (os seus + legados sem guia) ou participante aceito (só os seus).
 */
export type SlotAccess =
  { kind: 'manager' } | { kind: 'guide'; guideProfileId: string; owner: boolean }

export async function slotAccess(
  user: EditUser,
  pkg: { id: string; tenantId: string; conductorId: string | null },
): Promise<SlotAccess | null> {
  if (user.role !== 'CONDUTOR') return canEditPackage(user, pkg) ? { kind: 'manager' } : null

  const profile = await prisma.guideProfile.findUnique({
    where: { userId: user.sub },
    select: { id: true },
  })
  if (!profile) return null
  if (pkg.conductorId === user.sub)
    return { kind: 'guide', guideProfileId: profile.id, owner: true }

  // Lido a cada chamada: aceite revogado ou roteiro fora do ar corta o acesso na hora
  const link = await prisma.packageGuide.findFirst({
    where: {
      packageId: pkg.id,
      guideId: profile.id,
      status: 'ACCEPTED',
      guide: { user: { approvalStatus: 'APPROVED' } },
      package: {
        AND: [{ active: true, publishedAt: { not: null } }, tenantApproved, destinationNotArchived],
      },
    },
    select: { id: true },
  })
  return link ? { kind: 'guide', guideProfileId: profile.id, owner: false } : null
}

/** Filtro de horários visíveis para quem tem o acesso. */
export function slotScope(access: SlotAccess): Prisma.DepartureSlotWhereInput {
  if (access.kind === 'manager') return {}
  if (access.owner) return { OR: [{ guideId: access.guideProfileId }, { guideId: null }] }
  return { guideId: access.guideProfileId }
}

export function canTouchSlot(access: SlotAccess, slot: { guideId: string | null }): boolean {
  if (access.kind === 'manager') return true
  if (slot.guideId === access.guideProfileId) return true
  return access.owner && slot.guideId === null
}

/**
 * Reserva é do guia do horário (de qualquer tenant). O dono CONDUTOR só responde pelos
 * horários dele e pelos legados sem guia.
 */
export async function isBookingGuide(
  user: { sub: string },
  slot: { guideId: string | null; package: { conductorId: string | null } },
): Promise<boolean> {
  if (slot.guideId === null) return slot.package.conductorId === user.sub
  const profile = await prisma.guideProfile.findUnique({
    where: { userId: user.sub },
    select: { id: true },
  })
  return profile?.id === slot.guideId
}
