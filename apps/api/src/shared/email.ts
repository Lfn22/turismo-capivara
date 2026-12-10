import { Resend } from 'resend'

export interface EmailMessage {
  from: string
  to: string | string[]
  subject: string
  text?: string
  html?: string
  replyTo?: string
}

export interface EmailResult {
  data: { id: string } | null
  error: { message: string; statusCode?: number } | null
}

/** Contrato usado pelas rotas: igual ao do Resend (erro volta em `error`, não lança). */
export interface EmailClient {
  emails: { send(message: EmailMessage): Promise<EmailResult> }
}

let clientInstance: EmailClient | null | undefined

/**
 * Cliente de e-mail: Brevo quando BREVO_API_KEY existe; senão Resend (RESEND_API_KEY);
 * sem nenhuma das duas, null (envio desligado).
 */
export function getResend(): EmailClient | null {
  if (clientInstance !== undefined) return clientInstance

  if (process.env.BREVO_API_KEY) {
    clientInstance = brevoClient(process.env.BREVO_API_KEY)
  } else if (process.env.RESEND_API_KEY) {
    clientInstance = new Resend(process.env.RESEND_API_KEY) as unknown as EmailClient
  } else {
    console.warn('[email] BREVO_API_KEY/RESEND_API_KEY ausentes — e-mails desligados')
    clientInstance = null
  }
  return clientInstance
}

export function getEmailFrom(): string {
  return process.env.EMAIL_FROM ?? 'CAPI <noreply@capi.turismo>'
}

/** "CAPI <reservas@x.com>" → { name: 'CAPI', email: 'reservas@x.com' } */
export function parseAddress(address: string): { name?: string; email: string } {
  const match = address.match(/^\s*(.*?)\s*<([^>]+)>\s*$/)
  if (!match) return { email: address.trim() }
  const name = match[1].replace(/^"|"$/g, '')
  return name ? { name, email: match[2].trim() } : { email: match[2].trim() }
}

function brevoClient(apiKey: string): EmailClient {
  return {
    emails: {
      async send(message) {
        const to = (Array.isArray(message.to) ? message.to : [message.to]).map((email) => ({
          email,
        }))
        // O Brevo aceita um único corpo por envio: HTML quando houver, senão texto
        const body = message.html ? { htmlContent: message.html } : { textContent: message.text }
        try {
          const res = await fetch('https://api.brevo.com/v3/smtp/email', {
            method: 'POST',
            headers: {
              'api-key': apiKey,
              accept: 'application/json',
              'content-type': 'application/json',
            },
            body: JSON.stringify({
              sender: parseAddress(message.from),
              to,
              subject: message.subject,
              ...body,
              ...(message.replyTo ? { replyTo: { email: message.replyTo } } : {}),
            }),
          })
          const json = (await res.json().catch(() => ({}))) as {
            messageId?: string
            message?: string
          }
          if (!res.ok) {
            return {
              data: null,
              error: {
                message: json.message ?? `Brevo HTTP ${res.status}`,
                statusCode: res.status,
              },
            }
          }
          return { data: { id: json.messageId ?? '' }, error: null }
        } catch (err) {
          return { data: null, error: { message: (err as Error).message } }
        }
      },
    },
  }
}

/** Só para testes: esquece o cliente criado. */
export function resetEmailClientForTests(): void {
  clientInstance = undefined
}
