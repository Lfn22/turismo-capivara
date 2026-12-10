import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { guideRejectedSubject, guideRejectedEmail } from './guide-rejected-email'

const guideRejectedEmailText = (p: Parameters<typeof guideRejectedEmail>[0]) =>
  guideRejectedEmail(p).text

describe('guideRejectedEmail', () => {
  beforeEach(() => vi.stubEnv('WEB_URL', 'https://site.example'))
  afterEach(() => vi.unstubAllEnvs())

  it('subject is correct', () => {
    expect(guideRejectedSubject).toBe('Seu cadastro na CAPI precisa de ajustes')
  })

  it('text includes guide name, reason, profile URL and signature', () => {
    const result = guideRejectedEmailText({
      guideName: 'Roberto',
      reason: 'Foto de perfil ilegível',
    })
    expect(result).toContain('Roberto')
    expect(result).toContain('Foto de perfil ilegível')
    expect(result).toContain('https://site.example/guia/status')
    expect(result).toContain('reenvie o comprovante')
    expect(result).not.toContain('agência')
    expect(result).toContain('— Equipe CAPI')
  })

  it('motivo digitado pela equipe é escapado no HTML', () => {
    const r = guideRejectedEmail({ guideName: 'Ana', reason: 'Foto <b>ilegível</b>' })
    expect(r.html).toContain('CADASTRO')
    expect(r.html).toContain('Foto &lt;b&gt;ilegível&lt;/b&gt;')
    expect(r.text).toContain('Motivo: Foto <b>ilegível</b>')
  })
})
