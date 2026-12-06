import type { FastifyReply, FastifyRequest } from 'fastify'

/** Modo "em breve": a plataforma só divulga roteiros, sem reservas nem cadastro de parceiros. */
export function isEmBreve(): boolean {
  return process.env.EM_BREVE === 'true'
}

/**
 * preHandler que recusa a rota com 503 enquanto o modo em breve estiver ligado.
 * Responde direto, sem lançar erro: o handler de erros não manda o aviso ao Sentry.
 */
export function emBreve(message: string) {
  return async (_request: FastifyRequest, reply: FastifyReply) => {
    if (isEmBreve()) return reply.status(503).send({ message })
  }
}
