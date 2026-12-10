import { describe, it, expect } from 'vitest'
import { leadEmail } from './lead-email'

describe('leadEmail', () => {
  it('lead interno: sem contato, sem replyTo, nome escapado', () => {
    const r = leadEmail({
      name: '<i>Zé</i>',
      whatsapp: '86999990000',
      destinationTitle: 'Serra da Capivara',
      utmSource: null,
    })
    expect(r.replyTo).toBeUndefined()
    expect(r.html).not.toContain('Fale com o CAPI')
    expect(r.html).toContain('&lt;i&gt;Zé&lt;/i&gt;')
    expect(r.html).toContain('LEAD')
    expect(r.text).toContain('WhatsApp: 86999990000')
    expect(r.text).not.toContain('utm_source')
    expect(r.text).toContain('Aviso interno do CAPI.')
  })
})
