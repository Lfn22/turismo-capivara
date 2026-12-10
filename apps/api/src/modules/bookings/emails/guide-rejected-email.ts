import { renderEmail, type RenderedEmail } from '../../../shared/email-layout'
import { webUrl } from '../../../shared/web-url'

export const guideRejectedSubject = 'Seu cadastro na CAPI precisa de ajustes'

interface GuideRejectedEmailParams {
  guideName: string
  reason: string
}

export function guideRejectedEmail({ guideName, reason }: GuideRejectedEmailParams): RenderedEmail {
  return renderEmail({
    tag: 'CADASTRO',
    preheader: 'Veja o que ajustar para concluir seu cadastro.',
    title: 'Cadastro precisa de ajustes',
    intro: `Olá, ${guideName}! Seu cadastro de guia não foi aprovado desta vez.`,
    details: [['Motivo', reason]],
    paragraphs: ['Para corrigir, reenvie o comprovante na página de status do seu cadastro.'],
    button: { label: 'Corrigir meu cadastro', url: `${webUrl()}/guia/status` },
    reason: 'Você recebeu este e-mail porque se cadastrou como guia no CAPI.',
  })
}
