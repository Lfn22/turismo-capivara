import type { FastifyReply, FastifyRequest } from 'fastify'

let ultimoAvisoInvalido: string | null = null

/** Data de lançamento (env LANCAMENTO, ISO com fuso). Ausente ou inválida = já lançado. */
export function getLancamento(): Date | null {
  const raw = process.env.LANCAMENTO
  if (!raw) return null
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) {
    if (raw !== ultimoAvisoInvalido) {
      ultimoAvisoInvalido = raw
      console.warn(`LANCAMENTO inválida: ${raw}`)
    }
    return null
  }
  return date
}

/** `true` só se há data de lançamento válida e ela ainda não chegou. */
export function isPreLancamento(now: Date = new Date()): boolean {
  const lancamento = getLancamento()
  return lancamento !== null && now < lancamento
}

/**
 * preHandler que recusa a rota com 503 antes da data de lançamento.
 * Responde direto, sem lançar erro: o handler de erros não manda o aviso ao Sentry.
 */
export function preLancamento(message: string) {
  return async (_request: FastifyRequest, reply: FastifyReply) => {
    if (isPreLancamento()) return reply.status(503).send({ message })
  }
}

export type CampoOculto = 'price' | 'priceFrom' | 'extraGuidePrice' | 'departureSlots'

const CAMPOS_OCULTOS: readonly CampoOculto[] = [
  'price',
  'priceFrom',
  'extraGuidePrice',
  'departureSlots',
]

/** Antes do lançamento devolve cópia rasa sem preço e sem datas; depois, o próprio objeto. */
export function semPrecoEDatas<T extends object>(
  obj: T,
  now: Date = new Date(),
): Omit<T, CampoOculto> & Partial<Pick<T, Extract<keyof T, CampoOculto>>> {
  if (!isPreLancamento(now)) return obj
  const copia = { ...obj } as Record<string, unknown>
  for (const campo of CAMPOS_OCULTOS) delete copia[campo]
  return copia as ReturnType<typeof semPrecoEDatas<T>>
}
