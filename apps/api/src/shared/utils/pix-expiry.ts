// O Mercado Pago aceita date_of_expiration entre 30 minutos e 30 dias a partir da emissão.
// O vencimento é calculado antes da chamada, então 30 exatos chegaria abaixo do mínimo.
export const MIN_PIX_EXPIRY_MINUTES = 31

export function pixExpiryMinutes(): number {
  const value = Number(process.env.BOOKING_EXPIRY_MINUTES)
  if (!Number.isFinite(value)) return MIN_PIX_EXPIRY_MINUTES
  return Math.max(MIN_PIX_EXPIRY_MINUTES, value)
}
