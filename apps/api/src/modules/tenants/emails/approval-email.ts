import { webUrl } from '../../../shared/web-url'

interface ApprovalEmailParams {
  operatorName: string
  slug: string
}

export function approvalEmailText({ operatorName, slug }: ApprovalEmailParams): string {
  return `Olá, ${operatorName}!

Sua agência foi aprovada no CAPI e já está ativa no marketplace.

Acesse seu painel em: ${webUrl()}/${slug}/admin

Boas vendas!
— Equipe CAPI`
}
