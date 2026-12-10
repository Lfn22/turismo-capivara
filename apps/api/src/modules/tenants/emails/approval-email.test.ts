import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { approvalEmail } from './approval-email'

describe('approvalEmail', () => {
  beforeEach(() => vi.stubEnv('WEB_URL', 'https://site.example'))
  afterEach(() => vi.unstubAllEnvs())

  it('agência aprovada com botão do painel, na moldura CAPI', () => {
    const r = approvalEmail({ operatorName: 'Ana', slug: 'serra-tur' })
    expect(r.text).toContain('Ana')
    expect(r.text).toContain('Acessar painel: https://site.example/serra-tur/admin')
    expect(r.html).toContain('AGÊNCIA')
    expect(r.html).toContain('href="https://site.example/serra-tur/admin"')
    expect(r.replyTo).toBe('suportecapitur@gmail.com')
  })
})
