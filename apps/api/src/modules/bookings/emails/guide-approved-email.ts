import { webUrl } from '../../../shared/web-url'

export const guideApprovedSubject = 'Sua conta de guia foi aprovada — CAPI'

interface GuideApprovedEmailParams {
  guideName: string
  slug: string
}

export function guideApprovedEmailText({ guideName, slug }: GuideApprovedEmailParams): string {
  return `Olá, ${guideName}!

Sua conta de guia foi aprovada. Você já pode acessar seu painel e começar a receber reservas.

Acesse seu painel em: ${webUrl()}/${slug}/painel/dashboard

— Equipe CAPI`
}
