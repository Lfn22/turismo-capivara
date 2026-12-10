import { describe, it, expect } from 'vitest'
import { bookingCreatedSubject, bookingCreatedEmail } from './booking-created-email'

const bookingCreatedEmailText = (p: Parameters<typeof bookingCreatedEmail>[0]) =>
  bookingCreatedEmail(p).text

describe('bookingCreatedEmail', () => {
  it('NOTIF-01: subject is correct', () => {
    expect(bookingCreatedSubject).toBe('Reserva recebida — CAPI')
  })

  it('NOTIF-01: text includes bookingId, customerName, qrCode, paymentUrl', () => {
    const result = bookingCreatedEmailText({
      bookingId: 'booking-123',
      customerName: 'João Silva',
      qrCode: 'pix-qr-code-abc',
      paymentUrl: 'https://pagamento.capi.turismo/abc',
      expiresAt: new Date('2025-01-15T12:00:00-03:00'),
      cancelToken: 'abc123token',
      tenantSlug: 'meu-tenant',
    })
    expect(result).toContain('João Silva')
    // Código de 6 caracteres — o mesmo que "Minha reserva" aceita
    expect(result).toContain('Código da reserva: NG-123')
    expect(result).toContain('pix-qr-code-abc')
    expect(result).toContain('https://pagamento.capi.turismo/abc')
  })

  it('NOTIF-01: text includes payment deadline from expiresAt', () => {
    const expiresAt = new Date('2025-06-01T18:00:00Z')
    const result = bookingCreatedEmailText({
      bookingId: 'b-1',
      customerName: 'Maria',
      qrCode: 'qr',
      paymentUrl: 'http://pay.example',
      expiresAt,
      cancelToken: 'token1',
      tenantSlug: 'slug1',
    })
    // Must mention a deadline (formatted date string present)
    expect(result).toContain('Prazo para pagamento')
    expect(result).toContain('— Equipe CAPI')
  })

  it('NOTIF-01: text warns booking will be cancelled after deadline', () => {
    const result = bookingCreatedEmailText({
      bookingId: 'b-2',
      customerName: 'Carlos',
      qrCode: 'qr2',
      paymentUrl: 'http://pay2.example',
      expiresAt: new Date(),
      cancelToken: 'token2',
      tenantSlug: 'slug2',
    })
    expect(result).toContain('cancelada automaticamente')
  })

  it('SEC-02: text includes cancel link with cancelToken', () => {
    const result = bookingCreatedEmailText({
      bookingId: 'b-3',
      customerName: 'Ana',
      qrCode: 'qr3',
      paymentUrl: 'http://pay3.example',
      expiresAt: new Date(),
      cancelToken: 'myopaquetoken64chars',
      tenantSlug: 'meu-guia',
    })
    expect(result).toContain('myopaquetoken64chars')
    expect(result).toContain('/meu-guia/minha-reserva/cancelar?token=myopaquetoken64chars')
    expect(result).not.toContain('.capi.com.br')
  })

  it('html usa a moldura CAPI e traz os mesmos dados', () => {
    const r = bookingCreatedEmail({
      bookingId: 'booking-123',
      customerName: 'João Silva',
      qrCode: 'pix-qr',
      paymentUrl: 'https://pay.example/a?x=1&y=2',
      expiresAt: new Date('2025-01-15T12:00:00-03:00'),
      cancelToken: 'tok',
      tenantSlug: 'slug',
    })
    expect(r.html).toContain('RESERVA')
    expect(r.html).toContain('João Silva')
    expect(r.html).toContain('NG-123')
    expect(r.html).toContain('href="https://pay.example/a?x=1&amp;y=2"')
    expect(r.replyTo).toBe('suportecapitur@gmail.com')
  })

  it('sem link de pagamento, não mostra botão de pagar', () => {
    const r = bookingCreatedEmail({
      bookingId: 'b-9',
      customerName: 'Ana',
      qrCode: 'qr',
      paymentUrl: '',
      expiresAt: new Date(),
      cancelToken: 't',
      tenantSlug: 's',
    })
    expect(r.html).not.toContain('Pagar com PIX')
    expect(r.text).not.toContain('Pagar com PIX')
  })

  it('link de cancelamento é clicável no HTML e o código PIX fica em bloco próprio', () => {
    const r = bookingCreatedEmail({
      bookingId: 'b-5',
      customerName: 'Ana',
      qrCode: 'PIXCODE123',
      paymentUrl: '',
      expiresAt: new Date(),
      cancelToken: 'tk',
      tenantSlug: 'sl',
    })
    expect(r.html).toMatch(/<a href="[^"]*\/sl\/minha-reserva\/cancelar\?token=tk"/)
    expect(r.html).toMatch(/>PIXCODE123<\/p>/)
  })
})
