import { renderEmail, type RenderedEmail } from '../../../shared/email-layout'

interface PasswordResetEmailParams {
  name: string
  resetLink: string
}

export function passwordResetEmail({ name, resetLink }: PasswordResetEmailParams): RenderedEmail {
  return renderEmail({
    tag: 'CONTA',
    preheader: 'Use o botão para criar uma nova senha.',
    title: 'Redefinição de senha',
    intro: `Olá, ${name}! Recebemos uma solicitação para redefinir a senha da sua conta.`,
    button: { label: 'Redefinir senha', url: resetLink },
    notice: 'O link vale por 1 hora. Se você não pediu a redefinição, ignore este e-mail.',
    reason:
      'Você recebeu este e-mail porque alguém pediu para redefinir a senha da sua conta CAPI.',
  })
}
