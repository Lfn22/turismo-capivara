import { renderEmail, type RenderedEmail } from '../../../shared/email-layout'

export function emailChangeCodeEmail({ code }: { code: string }): RenderedEmail {
  return renderEmail({
    tag: 'CONTA',
    preheader: 'Seu código de confirmação do CAPI.',
    title: 'Confirme seu novo e-mail',
    intro:
      'Recebemos uma solicitação para usar este endereço como e-mail de acesso a uma conta CAPI.',
    code: { label: 'Seu código', value: code },
    notice: 'O código vale por 15 minutos. Se você não fez essa solicitação, ignore este e-mail.',
    reason:
      'Você recebeu este e-mail porque este endereço foi informado para acessar uma conta CAPI.',
  })
}
