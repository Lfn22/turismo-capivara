import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { guideApprovedSubject, guideApprovedEmail } from './guide-approved-email'

const guideApprovedEmailText = (p: Parameters<typeof guideApprovedEmail>[0]) =>
  guideApprovedEmail(p).text

describe('guideApprovedEmail', () => {
  beforeEach(() => vi.stubEnv('WEB_URL', 'https://site.example'))
  afterEach(() => vi.unstubAllEnvs())

  it('NOTIF-03: subject is correct', () => {
    expect(guideApprovedSubject).toBe('Boas-vindas ao CAPI — sua conta de guia foi aprovada')
  })

  it('traz o briefing de boas-vindas: vantagens, primeiros passos e suporte', () => {
    const result = guideApprovedEmailText({ guideName: 'Marina', slug: 'mt' })
    expect(result).toContain('Boas-vindas ao CAPI')
    expect(result).toContain('Visibilidade')
    expect(result).toContain('turismo no Piauí')
    expect(result).not.toMatch(/pagamento/i)
    expect(result).toContain('Para começar')
    expect(result).toContain('suporte')
  })

  it('NOTIF-03: text includes guideName and profile URL with slug', () => {
    const result = guideApprovedEmailText({
      guideName: 'Roberto Explorador',
      slug: 'capivara-adventures',
    })
    expect(result).toContain('Roberto Explorador')
    expect(result).toContain('https://site.example/capivara-adventures/painel/dashboard')
    expect(result).toContain('— Equipe CAPI')
  })

  it('NOTIF-03: text confirms guide account was approved', () => {
    const result = guideApprovedEmailText({
      guideName: 'Marina',
      slug: 'marina-tours',
    })
    expect(result).toContain('aprovada')
    expect(result).toContain('reservas')
  })

  it('html usa a moldura CAPI com botão do painel', () => {
    const r = guideApprovedEmail({ guideName: 'Marina', slug: 'mt' })
    expect(r.html).toContain('CADASTRO')
    expect(r.html).toContain('Marina')
    expect(r.html).toContain('href="https://site.example/mt/painel/dashboard"')
    expect(r.replyTo).toBe('suportecapitur@gmail.com')
  })
})
