import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { guideRejectedSubject, guideRejectedEmailText } from './guide-rejected-email'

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
})
