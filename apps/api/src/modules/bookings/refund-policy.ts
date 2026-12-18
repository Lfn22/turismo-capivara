const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Percentual devolvido ao turista quando ELE cancela uma reserva paga
 * (Termos, cláusulas 5 e 6). Cancelamento pelo guia/agência é sempre 100%.
 *  - até 7 dias depois do pagamento (CDC Art. 49): 100%
 *  - 7 dias ou mais antes do início: 100%
 *  - menos de 7 dias e até 48h antes: 50%
 *  - menos de 48h antes: 30%
 */
export function touristRefundPercent(
  paidAt: Date,
  startsAt: Date,
  now: Date = new Date(),
): 100 | 50 | 30 {
  if (now.getTime() - paidAt.getTime() <= 7 * DAY_MS) return 100
  const untilStart = startsAt.getTime() - now.getTime()
  if (untilStart >= 7 * DAY_MS) return 100
  if (untilStart >= 2 * DAY_MS) return 50
  return 30
}

/** Valor em reais (2 casas) a estornar para o percentual dado. */
export function refundAmountFor(amount: number, percent: number): number {
  return Math.round(amount * percent) / 100
}
