import { renderEmail, type RenderedEmail } from '../../../shared/email-layout'

export function emailChangedEmail(): RenderedEmail {
  return renderEmail({
    tag: 'CONTA',
    preheader: 'O e-mail de acesso da sua conta CAPI mudou.',
    title: 'E-mail de acesso alterado',
    intro:
      'Seu e-mail de acesso foi alterado. A partir de agora, use o novo endereço para entrar na sua conta CAPI.',
    notice: 'Se você não reconhece essa alteração, fale com o suporte imediatamente.',
    reason: 'Você recebeu este e-mail porque este era o e-mail de acesso da sua conta CAPI.',
  })
}
