import { renderEmail, type RenderedEmail } from '../../../shared/email-layout'

export function digestSubject(n: number): string {
  return `Você tem ${n} novidade(s) na CAPI`
}

interface DigestEmailParams {
  name: string
  items: { title: string; body: string; count: number }[]
  link: string
}

export function digestEmail({ name, items, link }: DigestEmailParams): RenderedEmail {
  return renderEmail({
    tag: 'NOVIDADES',
    preheader: `${items.length} novidade(s) esperando por você.`,
    title: 'Você tem novidades',
    intro: `Olá, ${name}! Você tem novidades não lidas na CAPI:`,
    details: items.map((i) => [i.title, `${i.body}${i.count > 1 ? ` (${i.count}x)` : ''}`]),
    button: { label: 'Ver novidades', url: link },
    footerLink: { label: 'Ver minhas notificações', url: link },
    reason: 'Você recebeu este e-mail porque tem notificações não lidas no CAPI.',
  })
}
