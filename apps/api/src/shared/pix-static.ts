/**
 * BR Code de PIX estático (padrão EMV do Banco Central), usado no modo PAYMENT_MODE=pix_fixo:
 * o turista paga direto na chave da plataforma e o super-admin confirma conferindo o extrato.
 */

export interface StaticPixInput {
  key: string
  name: string
  city: string
  /** Em reais; ausente = o pagador digita o valor */
  amount?: number
  txid: string
}

const field = (id: string, value: string) => `${id}${String(value.length).padStart(2, '0')}${value}`

/** Maiúsculas, sem acento, cortado no limite do campo */
const normalize = (s: string, max: number) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim()
    .slice(0, max)

/** CRC16-CCITT (polinômio 0x1021, início 0xFFFF), em hexadecimal maiúsculo com 4 dígitos */
export function crc16(payload: string): string {
  let crc = 0xffff
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1
      crc &= 0xffff
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

export function buildStaticPix({ key, name, city, amount, txid }: StaticPixInput): string {
  // Só letras e números; sem nenhum, '***' (o mesmo que os bancos usam)
  const cleanTxid = txid.replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***'
  const payload =
    field('00', '01') +
    field('26', field('00', 'br.gov.bcb.pix') + field('01', key)) +
    field('52', '0000') +
    field('53', '986') +
    (amount !== undefined ? field('54', amount.toFixed(2)) : '') +
    field('58', 'BR') +
    field('59', normalize(name, 25)) +
    field('60', normalize(city, 15)) +
    field('62', field('05', cleanTxid)) +
    '6304'
  return payload + crc16(payload)
}

/** Reserva de PIX fixo: tem o código do PIX e nenhuma cobrança do Mercado Pago */
export function isPixFixo(b: { qrCode: string | null; paymentId: string | null }): boolean {
  return !!b.qrCode && !b.paymentId
}
