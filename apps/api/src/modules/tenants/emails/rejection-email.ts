import { renderEmail, type RenderedEmail } from '../../../shared/email-layout'

interface RejectionEmailParams {
  operatorName: string
  rejectionReason: string
}

export function rejectionEmail({
  operatorName,
  rejectionReason,
}: RejectionEmailParams): RenderedEmail {
  return renderEmail({
    tag: 'AGÊNCIA',
    preheader: 'Há uma atualização sobre o cadastro da sua agência.',
    title: 'Atualização do seu cadastro',
    intro: `Olá, ${operatorName}. Infelizmente sua solicitação de cadastro no CAPI foi rejeitada.`,
    details: [['Motivo', rejectionReason]],
    paragraphs: ['Em caso de dúvidas, entre em contato com nosso suporte.'],
    reason: 'Você recebeu este e-mail porque cadastrou sua agência no CAPI.',
  })
}
