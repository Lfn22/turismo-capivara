import { FastifyInstance } from 'fastify'
import prisma from '../../database'
import { Sentry } from '../../shared/sentry'

/**
 * Passeio terminado (saída + duração do roteiro, em horas) → reserva CONFIRMED/CHECKED_IN vira
 * COMPLETED. Libera a avaliação, tira o passeio de "Próximas" e impede cancelar/estornar depois.
 * Uma única instrução condicionada ao status: rodar em duas instâncias ao mesmo tempo é inofensivo.
 * As colunas são timestamp sem fuso gravadas em UTC (Prisma): compara com o agora em UTC, não com
 * now(), que dependeria do TimeZone da sessão do banco.
 */
export async function completeFinishedBookings(): Promise<number> {
  return prisma.$executeRaw`
    UPDATE "Booking" AS b
    SET "status" = 'COMPLETED', "updatedAt" = (now() AT TIME ZONE 'UTC')
    FROM "DepartureSlot" AS s
    JOIN "TourPackage" AS p ON p."id" = s."packageId"
    WHERE b."slotId" = s."id"
      AND b."status" IN ('CONFIRMED', 'CHECKED_IN')
      AND s."startsAt" + make_interval(hours => GREATEST(p."duration", COALESCE(p."durationMaxHours", 0))) < (now() AT TIME ZONE 'UTC')`
}

export function createBookingCompletionJob(app: FastifyInstance) {
  return {
    cronTime: '*/30 * * * *',
    onTick: async () => {
      // Rejeição aqui viraria unhandledRejection e derrubaria o processo
      try {
        const count = await completeFinishedBookings()
        if (count > 0) app.log.info(`[cron:completion] ${count} reserva(s) concluída(s)`)
      } catch (err) {
        app.log.error({ err }, '[cron:completion] Job failed')
        Sentry.captureException(err, { tags: { job: 'booking-completion' } })
      }
    },
    start: true,
  }
}
