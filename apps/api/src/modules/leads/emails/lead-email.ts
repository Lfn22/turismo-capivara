import { renderEmail, type RenderedEmail } from '../../../shared/email-layout'

interface LeadEmailParams {
  name: string
  whatsapp: string
  destinationTitle: string
  packageName?: string | null
  travelMonth?: string | null
  utmSource?: string | null
  utmMedium?: string | null
  utmCampaign?: string | null
  utmContent?: string | null
  utmTerm?: string | null
}

/** Aviso interno da equipe: sem bloco de contato nem Reply-To de suporte. */
export function leadEmail(lead: LeadEmailParams): RenderedEmail {
  return renderEmail({
    tag: 'LEAD',
    preheader: `${lead.name} — ${lead.destinationTitle}`,
    title: 'Novo lead',
    intro: `${lead.name} pediu contato sobre ${lead.destinationTitle}.`,
    details: [
      ['Nome', lead.name],
      ['WhatsApp', lead.whatsapp],
      ['Destino', lead.destinationTitle],
      ['Roteiro', lead.packageName],
      ['Mês da viagem', lead.travelMonth],
      ['utm_source', lead.utmSource],
      ['utm_medium', lead.utmMedium],
      ['utm_campaign', lead.utmCampaign],
      ['utm_content', lead.utmContent],
      ['utm_term', lead.utmTerm],
    ],
    reason: 'Aviso interno do CAPI.',
    internal: true,
  })
}
