import type { FastifyReply, FastifyRequest } from 'fastify'
import { Sentry } from '../sentry'
import { AppError } from './AppError'
import { pathOnly } from '../utils/log-url'

export function errorHandler(err: unknown, request: FastifyRequest, reply: FastifyReply): void {
  const { statusCode, code, message } = (err ?? {}) as {
    statusCode?: unknown
    code?: unknown
    message?: string
  }

  if (typeof statusCode === 'number' && statusCode >= 400 && statusCode < 500) {
    request.log.warn({ statusCode, message }, 'Erro do cliente')
    // Erros do próprio Fastify (JSON malformado etc.) vêm com mensagem em inglês
    const isFastify = typeof code === 'string' && code.startsWith('FST_')
    reply.status(statusCode).send({ message: isFastify ? 'Requisição inválida' : message })
    return
  }

  Sentry.withScope((scope) => {
    const params = request.params as Record<string, string>
    if (params?.slug) scope.setTag('tenant_slug', params.slug)
    const user = request.user as { sub?: string } | undefined
    if (user?.sub) scope.setUser({ id: user.sub })
    // Padrão da rota (sem ids nem query com PII)
    scope.setTag('route', `${request.method} ${request.routeOptions?.url ?? pathOnly(request.url)}`)
    Sentry.captureException(err)
  })
  request.log.error(err)

  if (err instanceof AppError) {
    reply.status(err.statusCode).send({ message: err.message })
    return
  }
  reply.status(500).send({ message: 'Erro interno do servidor' })
}
