/**
 * Gera os HTMLs de todos os e-mails em apps/api/.email-preview/ para revisão visual.
 * Uso: pnpm --filter api emails:preview
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { bookingCreatedEmail } from '../src/modules/bookings/emails/booking-created-email'
import { bookingGuideNotificationEmail } from '../src/modules/bookings/emails/booking-guide-notification-email'
import { bookingConfirmedEmail } from '../src/modules/bookings/emails/booking-confirmed-email'
import {
  bookingCancelledEmail,
  bookingCancelledByOperatorEmail,
} from '../src/modules/bookings/emails/booking-cancelled-email'
import { bookingExpiredEmail } from '../src/modules/bookings/emails/booking-expired-email'
import { guideApprovedEmail } from '../src/modules/bookings/emails/guide-approved-email'
import { guideRejectedEmail } from '../src/modules/bookings/emails/guide-rejected-email'
import { approvalEmail } from '../src/modules/tenants/emails/approval-email'
import { rejectionEmail } from '../src/modules/tenants/emails/rejection-email'
import { passwordResetEmail } from '../src/modules/auth/emails/password-reset-email'
import { emailChangeCodeEmail } from '../src/modules/account/emails/email-change-code-email'
import { emailChangedEmail } from '../src/modules/account/emails/email-changed-email'
import { digestEmail } from '../src/modules/notifications/emails/digest-email'
import { leadEmail } from '../src/modules/leads/emails/lead-email'

// webUrl() lê a variável na hora da chamada
process.env.WEB_URL ??= 'https://capiturismo.com.br'

const startsAt = new Date('2026-12-20T08:00:00-03:00')
const booking = { customerName: 'Ana Souza', packageName: 'Trilha da Pedra Furada', startsAt }

const emails: [string, { html: string }][] = [
  [
    'reserva-recebida',
    bookingCreatedEmail({
      bookingId: 'ckx9booking1a2b3c',
      customerName: 'Ana Souza',
      qrCode: '00020126580014br.gov.bcb.pix0136a1b2c3d4-exemplo',
      paymentUrl: 'https://www.mercadopago.com.br/checkout?pref=123&x=1',
      expiresAt: new Date('2026-12-10T21:30:00-03:00'),
      cancelToken: 'tok123',
      tenantSlug: 'serra-tur',
    }),
  ],
  [
    'nova-reserva-guia',
    bookingGuideNotificationEmail({
      bookingId: 'ckx9booking1a2b3c',
      customerName: 'Ana Souza',
      pax: 3,
      packageName: 'Trilha da Pedra Furada',
      slotDate: startsAt,
    }),
  ],
  [
    'reserva-confirmada',
    bookingConfirmedEmail({
      bookingId: 'ckx9booking1a2b3c',
      customerName: 'Ana Souza',
      packageName: 'Trilha da Pedra Furada',
      guideName: 'João Silva',
      startsAt,
      meetingPoint: 'Portaria do Parque Nacional',
    }),
  ],
  [
    'reserva-confirmada-manual',
    bookingConfirmedEmail({
      bookingId: 'ckx9booking1a2b3c',
      customerName: 'Ana Souza',
      packageName: 'Trilha da Pedra Furada',
      guideName: 'João Silva',
      startsAt,
      meetingPoint: null,
      manual: true,
    }),
  ],
  ['cancelamento-confirmado', bookingCancelledEmail(booking)],
  ['reserva-cancelada-agencia', bookingCancelledByOperatorEmail({ ...booking, refunded: true })],
  [
    'reserva-expirada',
    bookingExpiredEmail({
      bookingId: 'ckx9booking1a2b3c',
      customerName: 'Ana Souza',
      packageName: 'Trilha da Pedra Furada',
      slug: 'serra-tur',
    }),
  ],
  ['guia-aprovado', guideApprovedEmail({ guideName: 'João Silva', slug: 'serra-tur' })],
  [
    'guia-ajustes',
    guideRejectedEmail({
      guideName: 'João Silva',
      reason: 'Comprovante de cadastro no Cadastur ilegível',
    }),
  ],
  ['agencia-aprovada', approvalEmail({ operatorName: 'Maria', slug: 'serra-tur' })],
  [
    'agencia-recusada',
    rejectionEmail({
      operatorName: 'Maria',
      rejectionReason: 'CNPJ não confere com a razão social',
    }),
  ],
  [
    'redefinir-senha',
    passwordResetEmail({
      name: 'Ana Souza',
      resetLink: 'https://capiturismo.com.br/reset-password?token=abc',
    }),
  ],
  ['codigo-troca-email', emailChangeCodeEmail({ code: '042137' })],
  ['email-alterado', emailChangedEmail()],
  [
    'resumo-novidades',
    digestEmail({
      name: 'Ana',
      items: [
        { title: 'Nova reserva', body: 'Trilha da Pedra Furada', count: 2 },
        { title: 'Nova avaliação', body: 'Nota 5 de Carlos', count: 1 },
      ],
      link: 'https://capiturismo.com.br/',
    }),
  ],
  [
    'novo-lead',
    leadEmail({
      name: 'Carlos Lima',
      whatsapp: '(89) 99999-0000',
      destinationTitle: 'Serra da Capivara',
      packageName: 'Trilha da Pedra Furada',
      travelMonth: 'Janeiro',
      utmSource: 'instagram',
    }),
  ],
]

const dir = join(process.cwd(), '.email-preview')
mkdirSync(dir, { recursive: true })
emails.forEach(([name, { html }], i) => {
  writeFileSync(join(dir, `${String(i + 1).padStart(2, '0')}-${name}.html`), html)
})
const links = emails
  .map(
    ([name], i) => `<li><a href="${String(i + 1).padStart(2, '0')}-${name}.html">${name}</a></li>`,
  )
  .join('\n')
writeFileSync(
  join(dir, 'index.html'),
  `<!DOCTYPE html><meta charset="utf-8"><title>E-mails CAPI</title><h1>E-mails CAPI</h1><ol>${links}</ol>`,
)
console.log(`${emails.length} e-mails gerados em ${dir}`)
