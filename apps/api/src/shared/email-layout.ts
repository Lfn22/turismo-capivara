import { webUrl } from './web-url'

/**
 * Moldura visual dos e-mails do CAPI (direção B: topo branco com logo, corpo com
 * etiqueta ocre, rodapé terra com contato). HTML e texto saem dos mesmos dados.
 * Spec: docs/superpowers/specs/2026-12-09-emails-marca-design.md
 */

export const SUPPORT_EMAIL = 'suportecapitur@gmail.com'

const TAGLINE = 'caminho entre quem explora e quem opera'
const SITE = 'capiturismo.com.br'

const C = {
  page: '#f7f5f2',
  card: '#ffffff',
  border: '#e3ddd5',
  text: '#1c1916',
  secondary: '#5f574e',
  label: '#7d7469',
  rule: '#efebe6',
  primary: '#9a621c',
  link: '#82511a',
  footer: '#3d2415',
  footerText: '#f7f5f2',
  footerSecondary: '#cdc5bb',
  footerRule: '#5c3d2a',
  footerAccent: '#e0ae63',
  noticeBg: '#fbf6ec',
  noticeBorder: '#edd09f',
}

const SERIF = "Georgia, 'Times New Roman', serif"
const SANS = 'Arial, Helvetica, sans-serif'

export type EmailTag = 'RESERVA' | 'CADASTRO' | 'AGÊNCIA' | 'CONTA' | 'NOVIDADES' | 'LEAD'
export type EmailDetail = [label: string, value: string | number | null | undefined]

export interface EmailContent {
  tag: EmailTag
  /** Texto oculto exibido ao lado do assunto na caixa de entrada */
  preheader: string
  title: string
  intro: string
  /** Pares com valor null/undefined/'' são omitidos */
  details?: EmailDetail[]
  code?: { label: string; value: string }
  paragraphs?: string[]
  notice?: string
  button?: { label: string; url: string }
  /** Link de texto clicável abaixo do botão (ex.: cancelar reserva) */
  secondaryLink?: { label: string; url: string }
  /** "Você recebeu este e-mail porque …" */
  reason: string
  footerLink?: { label: string; url: string }
  /** E-mail interno da equipe: sem bloco de contato e sem replyTo */
  internal?: boolean
}

export interface RenderedEmail {
  html: string
  text: string
  replyTo?: string
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function presentDetails(details: EmailDetail[] | undefined): [string, string][] {
  return (details ?? [])
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => [k, String(v)])
}

function renderText(c: EmailContent, details: [string, string][]): string {
  const blocks: string[] = [c.title, c.intro]
  if (details.length) blocks.push(details.map(([k, v]) => `${k}: ${v}`).join('\n'))
  if (c.code) blocks.push(`${c.code.label}: ${c.code.value}`)
  for (const p of c.paragraphs ?? []) blocks.push(p)
  if (c.notice) blocks.push(c.notice)
  if (c.button) blocks.push(`${c.button.label}: ${c.button.url}`)
  if (c.secondaryLink) blocks.push(`${c.secondaryLink.label}: ${c.secondaryLink.url}`)

  const footer = ['— Equipe CAPI']
  if (!c.internal) footer.push(`Fale com o CAPI: ${SUPPORT_EMAIL} (ou responda este e-mail)`)
  if (c.footerLink) footer.push(`${c.footerLink.label}: ${c.footerLink.url}`)
  footer.push(c.reason)
  blocks.push(footer.join('\n'))

  return blocks.join('\n\n')
}

function renderHtml(c: EmailContent, details: [string, string][]): string {
  const e = escapeHtml
  const logoUrl = `${webUrl()}/images/email/logo-email.png`

  const detailsHtml = details.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 24px;">${details
        .map(
          ([k, v], i) =>
            `<tr><td style="padding:10px 12px 10px 0;${i < details.length - 1 ? `border-bottom:1px solid ${C.rule};` : ''}font:400 14px/1.4 ${SANS};color:${C.label};vertical-align:top;">${e(k)}</td><td align="right" style="padding:10px 0;${i < details.length - 1 ? `border-bottom:1px solid ${C.rule};` : ''}font:700 14px/1.4 ${SANS};color:${C.text};text-align:right;vertical-align:top;">${e(v)}</td></tr>`,
        )
        .join('')}</table>`
    : ''

  const codeHtml = c.code
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;"><tr><td align="center" style="background:${C.page};border-radius:12px;padding:18px;"><div style="font:400 13px/1.4 ${SANS};color:${C.label};margin:0 0 6px;">${e(c.code.label)}</div><div style="font:700 30px/1.2 ${SERIF};letter-spacing:6px;color:${C.text};">${e(c.code.value)}</div></td></tr></table>`
    : ''

  const paragraphsHtml = (c.paragraphs ?? [])
    .map(
      (p) =>
        `<p style="margin:0 0 16px;font:400 15px/1.6 ${SANS};color:${C.secondary};word-break:break-word;">${e(p)}</p>`,
    )
    .join('')

  const noticeHtml = c.notice
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;"><tr><td style="background:${C.noticeBg};border:1px solid ${C.noticeBorder};border-radius:12px;padding:14px 16px;font:400 14px/1.5 ${SANS};color:${C.text};">${e(c.notice)}</td></tr></table>`
    : ''

  const buttonHtml = c.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:8px auto 8px;"><tr><td align="center" bgcolor="${C.primary}" style="border-radius:12px;"><a href="${e(c.button.url)}" target="_blank" style="display:inline-block;padding:14px 28px;font:700 15px/1.2 ${SANS};color:#ffffff;text-decoration:none;border-radius:12px;">${e(c.button.label)}</a></td></tr></table>`
    : ''

  const secondaryLinkHtml = c.secondaryLink
    ? `<p style="margin:16px 0 0;text-align:center;font:400 14px/1.5 ${SANS};"><a href="${e(c.secondaryLink.url)}" target="_blank" style="color:${C.link};text-decoration:underline;">${e(c.secondaryLink.label)}</a></p>`
    : ''

  const contactHtml = c.internal
    ? ''
    : `<div style="font:700 17px/1.3 ${SERIF};color:${C.footerText};margin:0 0 6px;">Fale com o CAPI</div><div style="font:400 14px/1.6 ${SANS};color:${C.footerText};"><a href="mailto:${SUPPORT_EMAIL}" style="color:${C.footerAccent};text-decoration:none;font-weight:700;">${SUPPORT_EMAIL}</a> · ou responda este e-mail</div>`

  const footerLinkHtml = c.footerLink
    ? `<br><a href="${e(c.footerLink.url)}" style="color:${C.footerAccent};text-decoration:underline;">${e(c.footerLink.label)}</a>`
    : ''

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${e(c.title)}</title>
<style>
@media (max-width:620px) {
  .capi-shell { padding:12px 8px !important; }
  .capi-pad { padding-left:20px !important; padding-right:20px !important; }
  .capi-title { font-size:22px !important; }
}
</style>
</head>
<body style="margin:0;padding:0;background:${C.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.page};">${e(c.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page};">
<tr><td align="center" class="capi-shell" style="padding:32px 16px;">
<!--[if mso]><table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;border-collapse:separate;">
<tr><td align="center" style="background:${C.card};border:1px solid ${C.border};border-bottom:0;border-radius:12px 12px 0 0;padding:28px 24px 12px;">
<img src="${e(logoUrl)}" width="120" alt="CAPI" style="display:block;width:120px;max-width:120px;height:auto;border:0;font:700 28px/1.2 ${SERIF};color:${C.footer};letter-spacing:4px;">
</td></tr>
<tr><td class="capi-pad" style="background:${C.card};border:1px solid ${C.border};border-top:0;border-bottom:0;padding:12px 40px 32px;">
<div style="text-align:center;font:700 12px/1 ${SANS};letter-spacing:2px;text-transform:uppercase;color:${C.primary};margin:8px 0 14px;">${e(c.tag)}</div>
<h1 class="capi-title" style="margin:0 0 12px;text-align:center;font:700 26px/1.25 ${SERIF};color:${C.text};">${e(c.title)}</h1>
<p style="margin:0 0 24px;text-align:center;font:400 15px/1.6 ${SANS};color:${C.secondary};">${e(c.intro)}</p>
${detailsHtml}${codeHtml}${paragraphsHtml}${noticeHtml}${buttonHtml}${secondaryLinkHtml}
</td></tr>
<tr><td align="center" class="capi-pad" style="background:${C.footer};border-radius:0 0 12px 12px;padding:28px 40px;">
${contactHtml}
<div style="border-top:1px solid ${C.footerRule};margin:${c.internal ? '0' : '18px'} 0 0;padding-top:16px;font:400 12px/1.6 ${SANS};color:${C.footerSecondary};">
${TAGLINE} · <a href="https://${SITE}" style="color:${C.footerSecondary};text-decoration:none;">${SITE}</a><br>${e(c.reason)}${footerLinkHtml}
</div>
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`
}

export function renderEmail(c: EmailContent): RenderedEmail {
  const details = presentDetails(c.details)
  return {
    html: renderHtml(c, details),
    text: renderText(c, details),
    ...(c.internal ? {} : { replyTo: SUPPORT_EMAIL }),
  }
}
