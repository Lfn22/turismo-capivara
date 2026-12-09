/** URL pública do site (links em e-mails). WEB_URL tem prioridade; sem barra no final. */
export function webUrl(): string {
  return (process.env.WEB_URL ?? process.env.APP_URL ?? 'http://localhost:3000').replace(/\/+$/, '')
}
