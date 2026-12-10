import { describe, it, expect } from 'vitest'
import { emailChangeCodeEmail } from './email-change-code-email'

describe('emailChangeCodeEmail', () => {
  it('mostra o código nos dois formatos e avisa a validade', () => {
    const r = emailChangeCodeEmail({ code: '042137' })
    expect(r.html).toContain('042137')
    expect(r.html).toContain('CONTA')
    expect(r.text).toContain('Seu código: 042137')
    expect(r.text).toContain('15 minutos')
  })
})
