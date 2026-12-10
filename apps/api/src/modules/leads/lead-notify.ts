import type { FastifyBaseLogger } from 'fastify'
import type { Lead } from '@prisma/client'
import { getEmailFrom, getResend } from '../../shared/email'
import { leadEmail } from './emails/lead-email'

export async function notifyLeadCreated(
  log: FastifyBaseLogger,
  lead: Lead & { destinationTitle: string; packageName?: string },
): Promise<void> {
  try {
    const to = process.env.LEAD_NOTIFY_EMAIL
    const resend = to ? getResend() : null
    if (!to || !resend) {
      log.warn(
        { leadId: lead.id },
        '[leads] LEAD_NOTIFY_EMAIL/RESEND não configurado — e-mail de novo lead não enviado',
      )
      return
    }

    const result = await resend.emails.send({
      from: getEmailFrom(),
      to,
      subject: `Novo lead: ${lead.name} — ${lead.destinationTitle}`,
      ...leadEmail(lead),
    })
    if (result?.error) {
      log.warn(
        { err: result.error, leadId: lead.id },
        '[leads] Resend retornou erro ao notificar novo lead',
      )
    }
  } catch (err) {
    log.warn({ err, leadId: lead.id }, 'Falha ao notificar novo lead')
  }
}
