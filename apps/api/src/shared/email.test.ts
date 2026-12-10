import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { getResend, parseAddress, resetEmailClientForTests } from './email'

describe('parseAddress', () => {
  it('separa nome e e-mail', () => {
    expect(parseAddress('CAPI <reservas@capiturismo.com.br>')).toEqual({
      name: 'CAPI',
      email: 'reservas@capiturismo.com.br',
    })
  })
  it('aceita e-mail sem nome', () => {
    expect(parseAddress('reservas@capiturismo.com.br')).toEqual({
      email: 'reservas@capiturismo.com.br',
    })
  })
})

describe('getResend com Brevo', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    resetEmailClientForTests()
    vi.stubEnv('BREVO_API_KEY', 'chave-brevo')
    vi.stubEnv('RESEND_API_KEY', 'chave-resend')
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    fetchMock.mockReset()
    resetEmailClientForTests()
  })

  it('envia pela API do Brevo com remetente, destinatários e texto', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ messageId: '<m1>' }), { status: 201 }),
    )

    const result = await getResend()!.emails.send({
      from: 'CAPI <reservas@capiturismo.com.br>',
      to: ['ana@example.com'],
      subject: 'Assunto',
      text: 'Olá',
    })

    expect(result).toEqual({ data: { id: '<m1>' }, error: null })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://api.brevo.com/v3/smtp/email')
    expect(init.headers['api-key']).toBe('chave-brevo')
    expect(JSON.parse(init.body)).toEqual({
      sender: { name: 'CAPI', email: 'reservas@capiturismo.com.br' },
      to: [{ email: 'ana@example.com' }],
      subject: 'Assunto',
      textContent: 'Olá',
    })
  })

  it('HTML vai como htmlContent e destinatário único vira lista', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ messageId: 'm2' }), { status: 201 }))
    await getResend()!.emails.send({
      from: 'reservas@capiturismo.com.br',
      to: 'joao@example.com',
      subject: 'S',
      html: '<p>oi</p>',
    })
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.htmlContent).toBe('<p>oi</p>')
    expect(body.textContent).toBeUndefined()
    expect(body.to).toEqual([{ email: 'joao@example.com' }])
  })

  it('replyTo vira { email } no Brevo', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ messageId: 'm3' }), { status: 201 }))
    await getResend()!.emails.send({
      from: 'CAPI <reservas@capiturismo.com.br>',
      to: 'ana@example.com',
      subject: 'S',
      html: '<p>oi</p>',
      replyTo: 'suportecapitur@gmail.com',
    })
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).replyTo).toEqual({
      email: 'suportecapitur@gmail.com',
    })
  })

  it('sem replyTo, o corpo do Brevo não tem a chave replyTo', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ messageId: 'm4' }), { status: 201 }))
    await getResend()!.emails.send({ from: 'a@b.com', to: 'c@d.com', subject: 'S', text: 't' })
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).not.toHaveProperty('replyTo')
  })

  it('recusa do Brevo volta em error, sem lançar', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ message: 'sender not valid' }), { status: 400 }),
    )
    const result = await getResend()!.emails.send({
      from: 'x@y.com',
      to: 'a@b.com',
      subject: 'S',
      text: 't',
    })
    expect(result).toEqual({ data: null, error: { message: 'sender not valid', statusCode: 400 } })
  })

  it('falha de rede volta em error, sem lançar', async () => {
    fetchMock.mockRejectedValue(new Error('ECONNRESET'))
    const result = await getResend()!.emails.send({
      from: 'x@y.com',
      to: 'a@b.com',
      subject: 'S',
      text: 't',
    })
    expect(result).toEqual({ data: null, error: { message: 'ECONNRESET' } })
  })
})

describe('getResend sem Brevo', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    resetEmailClientForTests()
  })

  it('sem nenhuma chave, envio desligado', () => {
    resetEmailClientForTests()
    vi.stubEnv('BREVO_API_KEY', '')
    vi.stubEnv('RESEND_API_KEY', '')
    expect(getResend()).toBeNull()
  })

  it('só com RESEND_API_KEY continua usando o Resend (comportamento de hoje)', () => {
    resetEmailClientForTests()
    vi.stubEnv('BREVO_API_KEY', '')
    vi.stubEnv('RESEND_API_KEY', 're_teste')
    const client = getResend()
    expect(client).not.toBeNull()
    expect(client!.constructor.name).toBe('Resend')
  })
})
