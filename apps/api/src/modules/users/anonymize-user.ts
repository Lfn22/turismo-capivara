import { randomBytes, randomUUID } from 'node:crypto'
import prisma from '../../database'
import { revokeAllUserTokens } from '../auth/token.service'

export const REMOVED_NAME = 'Usuário Removido'

/**
 * Reservas do titular em QUALQUER tenant: só as vinculadas à conta. O e-mail do cadastro não é
 * confirmado, então reservas feitas sem login com o mesmo e-mail não provam titularidade.
 */
export function ownBookings(userId: string) {
  return { userId }
}

/**
 * LGPD eliminação/anonimização (Art. 18, VI) de uma conta de turista.
 * As reservas ficam (histórico transacional/fiscal), mas sem nenhum dado pessoal.
 */
export async function anonymizeUser(userId: string): Promise<void> {
  // Valor aleatório: um hash do e-mail seria reversível por dicionário
  const anonymizedEmail = `removido-${randomUUID()}@anonimo.invalid`
  const mine = ownBookings(userId)

  await prisma.$transaction(async (tx) => {
    // Sessões ativas morrem junto com a conta (refresh token valia 30 dias)
    await revokeAllUserTokens(userId, tx)

    await tx.user.update({
      where: { id: userId },
      data: {
        name: REMOVED_NAME,
        email: anonymizedEmail,
        cpf: null,
        photoUrl: null,
        pendingEmail: null,
        emailChangeCodeHash: null,
        emailChangeExpiresAt: null,
        // Senha inutilizável (não é um hash bcrypt válido)
        password: `!removido:${randomBytes(32).toString('hex')}`,
      },
    })

    // Relações via booking primeiro
    await tx.review.updateMany({
      where: { booking: mine },
      data: { customerName: REMOVED_NAME, customerEmail: anonymizedEmail },
    })
    await tx.testimonial.updateMany({
      where: { booking: mine },
      data: { touristName: REMOVED_NAME },
    })
    await tx.booking.updateMany({
      where: mine,
      data: {
        customerName: REMOVED_NAME,
        customerEmail: anonymizedEmail,
        customerPhone: '',
        customerCpfHash: null,
      },
    })

    await tx.favorite.deleteMany({ where: { userId } })
    await tx.notification.deleteMany({ where: { userId } })
  })
}
