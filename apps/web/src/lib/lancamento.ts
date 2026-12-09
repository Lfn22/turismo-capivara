// Sem React aqui: server components também importam este arquivo.

export type EstadoLancamento = {
  preLancamento: boolean
  textoValores: string | null
  textoDatas: string | null
}

const avisados = new Set<string>()

/** ISO com fuso (env LANCAMENTO). Ausente = null; inválida = null + aviso (uma vez por valor). */
export function parseLancamento(iso: string | null | undefined): Date | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) {
    if (!avisados.has(iso)) {
      avisados.add(iso)
      console.warn(`LANCAMENTO inválida: ${iso}`)
    }
    return null
  }
  return d
}

export function isPreLancamento(lancamento: Date | null, now: Date = new Date()): boolean {
  return lancamento !== null && now < lancamento
}

export function dataCurta(lancamento: Date): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }).format(lancamento)
}

export function textoValores(lancamento: Date): string {
  return `Valores a partir de ${dataCurta(lancamento)}`
}

export function textoDatas(lancamento: Date): string {
  return `Datas e reservas a partir de ${dataCurta(lancamento)}`
}

export function estadoLancamento(
  lancamento: Date | null,
  now: Date = new Date(),
): EstadoLancamento {
  if (!lancamento) return { preLancamento: false, textoValores: null, textoDatas: null }
  return {
    preLancamento: isPreLancamento(lancamento, now),
    textoValores: textoValores(lancamento),
    textoDatas: textoDatas(lancamento),
  }
}

/** Para server components: lê process.env.LANCAMENTO a cada chamada. */
export function lancamentoServidor(): EstadoLancamento {
  return estadoLancamento(parseLancamento(process.env.LANCAMENTO))
}
