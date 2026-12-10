import { renderEmail, type RenderedEmail } from '../../../shared/email-layout'
import { webUrl } from '../../../shared/web-url'

export const guideApprovedSubject = 'Sua conta de guia foi aprovada — CAPI'

interface GuideApprovedEmailParams {
  guideName: string
  slug: string
}

export function guideApprovedEmail({ guideName, slug }: GuideApprovedEmailParams): RenderedEmail {
  return renderEmail({
    tag: 'CADASTRO',
    preheader: 'Seu painel de guia já está liberado.',
    title: 'Conta de guia aprovada',
    intro: `Olá, ${guideName}! Sua conta de guia foi aprovada. Você já pode acessar seu painel e começar a receber reservas.`,
    button: { label: 'Acessar meu painel', url: `${webUrl()}/${slug}/painel/dashboard` },
    reason: 'Você recebeu este e-mail porque se cadastrou como guia no CAPI.',
  })
}
