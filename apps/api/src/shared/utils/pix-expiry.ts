// O Mercado Pago aceita date_of_expiration entre 30 minutos e 30 dias a partir da emissão.
// O vencimento é calculado antes da chamada, então 30 exatos chegaria abaixo do mínimo.
export const MIN_PIX_EXPIRY_MINUTES = 31

// PIX fixo: a vaga fica segurada 12 horas esperando o super-admin conferir o extrato
export const PIX_FIXO_EXPIRY_MINUTES = 720

export function pixExpiryMinutes(): number {
  const raw = process.env.BOOKING_EXPIRY_MINUTES
  if (!raw && process.env.PAYMENT_MODE === 'pix_fixo') return PIX_FIXO_EXPIRY_MINUTES
  const value = Number(raw)
  if (!Number.isFinite(value)) return MIN_PIX_EXPIRY_MINUTES
  return Math.max(MIN_PIX_EXPIRY_MINUTES, value)
}
