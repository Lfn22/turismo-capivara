import { renderEmail, type RenderedEmail } from '../../../shared/email-layout'
import { webUrl } from '../../../shared/web-url'

export const guideApprovedSubject = 'Boas-vindas ao CAPI — sua conta de guia foi aprovada'

interface GuideApprovedEmailParams {
  guideName: string
  slug: string
}

export function guideApprovedEmail({ guideName, slug }: GuideApprovedEmailParams): RenderedEmail {
  return renderEmail({
    tag: 'CADASTRO',
    preheader: 'Sua conta foi aprovada. Veja como começar e como contar com a gente.',
    title: 'Boas-vindas ao CAPI',
    intro: `Olá, ${guideName}! Sua conta de guia foi aprovada e seu painel já está liberado. A partir de hoje você faz parte do CAPI, o caminho entre quem explora e quem opera, e já pode começar a receber reservas.`,
    paragraphs: [
      'O CAPI existe para aproximar turistas de guias que conhecem o lugar de verdade. Quem procura uma experiência encontra você, compara roteiros com clareza e reserva direto com quem conduz a experiência.',
      'Visibilidade: seu perfil público e seus roteiros aparecem para turistas que já estão buscando o seu destino.',
      'Marketing a seu favor: a divulgação do CAPI é direcionada para o crescimento e a visibilidade dos guias e do turismo no Piauí. Quando a plataforma aparece, o seu trabalho aparece junto.',
      'Organização: roteiros, disponibilidade e reservas ficam reunidos em um só painel, sem planilhas nem mensagens perdidas.',
      'Para começar: complete seu perfil com foto e apresentação, cadastre seu primeiro roteiro e abra seus horários na disponibilidade. Perfis completos transmitem mais confiança a quem vai reservar.',
      'Este é o começo da nossa parceria. O CAPI cresce junto com os guias, e a sua experiência e as suas sugestões vão ajudar a definir os próximos passos da plataforma.',
    ],
    notice:
      'Conte com o nosso suporte desde o primeiro dia. Dúvidas sobre perfil, roteiros ou reservas? É só responder este e-mail que a gente ajuda.',
    button: { label: 'Acessar meu painel', url: `${webUrl()}/${slug}/painel/dashboard` },
    reason: 'Você recebeu este e-mail porque se cadastrou como guia no CAPI.',
  })
}
