import { describe, it, expect } from 'vitest'
import { passwordResetEmail } from './password-reset-email'

describe('passwordResetEmail', () => {
  it('botão leva ao link de redefinição, na moldura CAPI', () => {
    const link = 'https://capiturismo.com.br/reset-password?token=abc'
    const r = passwordResetEmail({ name: 'Ana', resetLink: link })
    expect(r.html).toContain('CONTA')
    expect(r.html).toContain(`href="${link}"`)
    expect(r.html).toContain('Ana')
    expect(r.text).toContain(`Redefinir senha: ${link}`)
    expect(r.text).toContain('1 hora')
    expect(r.replyTo).toBe('suportecapitur@gmail.com')
  })
})
