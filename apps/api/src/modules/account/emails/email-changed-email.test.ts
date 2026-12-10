import { describe, it, expect } from 'vitest'
import { emailChangedEmail } from './email-changed-email'

describe('emailChangedEmail', () => {
  it('avisa a troca e orienta procurar o suporte', () => {
    const r = emailChangedEmail()
    expect(r.html).toContain('Seu e-mail de acesso foi alterado')
    expect(r.html).toContain('CONTA')
    expect(r.text).toContain('suporte')
    expect(r.replyTo).toBe('suportecapitur@gmail.com')
  })
})
