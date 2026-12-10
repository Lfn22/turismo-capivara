import { describe, it, expect } from 'vitest'
import { digestEmail, digestSubject } from './digest-email'

describe('digestEmail', () => {
  it('assunto não muda', () => {
    expect(digestSubject(2)).toBe('Você tem 2 novidade(s) na CAPI')
  })

  it('itens, contagem e link de notificações', () => {
    const r = digestEmail({
      name: 'Ana',
      items: [
        { title: 'Nova reserva', body: 'Pedra Furada', count: 2 },
        { title: 'Avaliação', body: 'Nota 5', count: 1 },
      ],
      link: 'https://capiturismo.com.br/pendencias',
    })
    expect(r.text).toContain('Nova reserva: Pedra Furada (2x)')
    expect(r.text).toContain('Avaliação: Nota 5')
    expect(r.text).not.toContain('Nota 5 (1x)')
    expect(r.html).toContain('Ver minhas notificações')
    expect(r.html).toContain('href="https://capiturismo.com.br/pendencias"')
    expect(r.html).toContain('NOVIDADES')
    expect(r.replyTo).toBe('suportecapitur@gmail.com')
  })
})
