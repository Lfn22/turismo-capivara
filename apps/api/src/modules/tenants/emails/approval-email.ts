import { renderEmail, type RenderedEmail } from '../../../shared/email-layout'
import { webUrl } from '../../../shared/web-url'

interface ApprovalEmailParams {
  operatorName: string
  slug: string
}

export function approvalEmail({ operatorName, slug }: ApprovalEmailParams): RenderedEmail {
  return renderEmail({
    tag: 'AGÊNCIA',
    preheader: 'Sua agência já está ativa no marketplace.',
    title: 'Agência aprovada',
    intro: `Olá, ${operatorName}! Sua agência foi aprovada no CAPI e já está ativa no marketplace. Boas vendas!`,
    button: { label: 'Acessar painel', url: `${webUrl()}/${slug}/admin` },
    reason: 'Você recebeu este e-mail porque cadastrou sua agência no CAPI.',
  })
}
