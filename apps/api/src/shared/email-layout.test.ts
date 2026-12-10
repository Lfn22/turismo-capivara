import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { renderEmail, escapeHtml, SUPPORT_EMAIL, type EmailContent } from './email-layout'

const base: EmailContent = {
  tag: 'RESERVA',
  preheader: 'Sua reserva está garantida',
  title: 'Reserva confirmada',
  intro: 'Olá, Ana! Sua reserva está garantida.',
  reason: 'Você recebeu este e-mail porque fez uma reserva no CAPI.',
}

describe('renderEmail', () => {
  beforeEach(() => vi.stubEnv('WEB_URL', 'https://capiturismo.com.br'))
  afterEach(() => vi.unstubAllEnvs())

  it('moldura tem logo com alt estilizado, etiqueta, título, tagline e site', () => {
    const { html } = renderEmail(base)
    expect(html).toMatch(/^<!DOCTYPE html>/)
    expect(html).toContain('src="https://capiturismo.com.br/images/email/logo-email.png"')
    expect(html).toMatch(/<img[^>]+alt="CAPI"[^>]+style="[^"]*Georgia/)
    expect(html).toContain('RESERVA')
    expect(html).toContain('Reserva confirmada')
    expect(html).toContain('caminho entre quem explora e quem opera')
    expect(html).toContain('capiturismo.com.br')
    expect(html).toContain('#3d2415')
    expect(html).toContain('Sua reserva está garantida')
  })

  it('bloco de contato com mailto e replyTo de suporte', () => {
    const r = renderEmail(base)
    expect(SUPPORT_EMAIL).toBe('suportecapitur@gmail.com')
    expect(r.html).toContain('Fale com o CAPI')
    expect(r.html).toContain('href="mailto:suportecapitur@gmail.com"')
    expect(r.html).toContain('ou responda este e-mail')
    expect(r.replyTo).toBe('suportecapitur@gmail.com')
    expect(r.text).toContain('Fale com o CAPI: suportecapitur@gmail.com (ou responda este e-mail)')
  })

  it('internal: sem contato e sem replyTo', () => {
    const r = renderEmail({ ...base, internal: true })
    expect(r.html).not.toContain('Fale com o CAPI')
    expect(r.text).not.toContain('Fale com o CAPI')
    expect(r.replyTo).toBeUndefined()
  })

  it('escapa HTML em todo campo dinâmico, texto fica literal', () => {
    const r = renderEmail({
      ...base,
      intro: 'Olá, <script>x</script> & "Ana"',
      details: [['Nome', '<b>J</b>']],
    })
    expect(r.html).not.toContain('<script>')
    expect(r.html).toContain('&lt;script&gt;x&lt;/script&gt; &amp; &quot;Ana&quot;')
    expect(r.html).toContain('&lt;b&gt;J&lt;/b&gt;')
    expect(r.text).toContain('Olá, <script>x</script> & "Ana"')
  })

  it('detalhes nulos ou vazios são omitidos', () => {
    const r = renderEmail({
      ...base,
      details: [
        ['Código', 'A1B2C3'],
        ['Ponto de encontro', null],
        ['X', ''],
      ],
    })
    expect(r.text).toContain('Código: A1B2C3')
    expect(r.text).not.toContain('Ponto de encontro')
    expect(r.html).not.toContain('Ponto de encontro')
    expect(r.html).not.toContain('null')
  })

  it('botão: href escapado, texto com URL literal', () => {
    const r = renderEmail({ ...base, button: { label: 'Pagar', url: 'https://mp.com/p?a=1&b=2' } })
    expect(r.html).toContain('href="https://mp.com/p?a=1&amp;b=2"')
    expect(r.html).toContain('#9a621c')
    expect(r.text).toContain('Pagar: https://mp.com/p?a=1&b=2')
  })

  it('texto segue o formato fixo e termina no motivo', () => {
    const r = renderEmail({
      ...base,
      details: [['Código', 'A1']],
      notice: 'Aviso',
      button: { label: 'Ver', url: 'https://x' },
    })
    expect(r.text).toBe(
      'Reserva confirmada\n\nOlá, Ana! Sua reserva está garantida.\n\nCódigo: A1\n\nAviso\n\nVer: https://x\n\n— Equipe CAPI\nFale com o CAPI: suportecapitur@gmail.com (ou responda este e-mail)\nVocê recebeu este e-mail porque fez uma reserva no CAPI.',
    )
  })

  it('code, paragraphs e footerLink aparecem nos dois formatos', () => {
    const r = renderEmail({
      ...base,
      code: { label: 'Seu código', value: '123456' },
      paragraphs: ['P1'],
      footerLink: { label: 'Ver minhas notificações', url: 'https://x/n' },
    })
    for (const s of ['123456', 'P1', 'Ver minhas notificações']) {
      expect(r.html).toContain(s)
      expect(r.text).toContain(s)
    }
    expect(r.html).toContain('href="https://x/n"')
  })
})

describe('renderEmail — compatibilidade e links', () => {
  it('Outlook desktop recebe tabela fantasma de 600px (ignora max-width)', () => {
    const { html } = renderEmail(base)
    expect(html).toContain('<!--[if mso]><table role="presentation" width="600" align="center"')
    expect(html).toContain('<![endif]-->')
  })

  it('link secundário vira <a> clicável no HTML e "rótulo: url" no texto', () => {
    const r = renderEmail({
      ...base,
      secondaryLink: { label: 'Cancelar minha reserva', url: 'https://x/c?token=a&b=1' },
    })
    expect(r.html).toContain('href="https://x/c?token=a&amp;b=1"')
    expect(r.html).toContain('>Cancelar minha reserva</a>')
    expect(r.text).toContain('Cancelar minha reserva: https://x/c?token=a&b=1')
  })
})

describe('escapeHtml', () => {
  it('troca os cinco caracteres especiais', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    )
  })
})
