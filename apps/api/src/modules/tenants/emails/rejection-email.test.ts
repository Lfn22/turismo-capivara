import { describe, it, expect } from 'vitest'
import { rejectionEmail } from './rejection-email'

describe('rejectionEmail', () => {
  it('traz o motivo escapado no HTML e literal no texto', () => {
    const r = rejectionEmail({ operatorName: 'Ana', rejectionReason: 'CNPJ <inválido>' })
    expect(r.text).toContain('Motivo: CNPJ <inválido>')
    expect(r.html).toContain('CNPJ &lt;inválido&gt;')
    expect(r.html).toContain('AGÊNCIA')
  })
})
