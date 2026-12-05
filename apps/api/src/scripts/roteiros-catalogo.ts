import { z } from 'zod'

// Leitura da aba "roteiros" da planilha capi-roteiros-catalogo-base.xlsx.
// Só as colunas que existem em TourPackage; as de marketing (copys, utm, ângulo) ficam de fora.

const DIFICULDADE = { fácil: 'EASY', moderado: 'MODERATE', difícil: 'HARD' } as const

const textoObrigatorio = z.string().trim().min(1)
const inteiroPositivo = z.coerce.number().int().positive()

const linhaSchema = z.object({
  codigo: textoObrigatorio,
  destino_slug: textoObrigatorio,
  nome: textoObrigatorio,
  descricao: textoObrigatorio,
  preco_grupo_ref: z.coerce.number().positive(),
  capacidade_grupo: inteiroPositivo,
  duracao_horas: inteiroPositivo,
  dificuldade: z
    .string()
    .trim()
    .transform((v) => DIFICULDADE[v.toLowerCase() as keyof typeof DIFICULDADE])
    .pipe(z.enum(['EASY', 'MODERATE', 'HARD'], { message: 'use Fácil, Moderado ou Difícil' })),
  destaque_1: z.string().trim().optional(),
  destaque_2: z.string().trim().optional(),
  destaque_3: z.string().trim().optional(),
  destaque_4: z.string().trim().optional(),
})

export interface RoteiroCatalogo {
  codigo: string
  destinoSlug: string
  name: string
  description: string
  price: number
  capacity: number
  duration: number
  difficulty: 'EASY' | 'MODERATE' | 'HARD'
  highlights: string[]
}

type Celula = string | number | boolean | Date | null | undefined

/** Converte as linhas da planilha (a primeira é o cabeçalho) em roteiros; linhas inválidas viram erros. */
export function parseCatalogo(linhas: Celula[][]): {
  roteiros: RoteiroCatalogo[]
  erros: string[]
} {
  const [cabecalho, ...dados] = linhas
  if (!cabecalho) return { roteiros: [], erros: ['Planilha vazia'] }
  const colunas = cabecalho.map((c) => String(c ?? '').trim())

  const roteiros: RoteiroCatalogo[] = []
  const erros: string[] = []
  const vistos = new Map<string, number>()

  dados.forEach((linha, i) => {
    const numeroLinha = i + 2
    if (linha.every((c) => c == null || String(c).trim() === '')) return

    const bruto: Record<string, unknown> = {}
    colunas.forEach((col, j) => {
      const v = linha[j]
      bruto[col] = v == null ? undefined : typeof v === 'string' ? v : String(v)
    })

    const r = linhaSchema.safeParse(bruto)
    if (!r.success) {
      const problemas = r.error.issues.map((iss) => `${iss.path.join('.')}: ${iss.message}`)
      erros.push(`Linha ${numeroLinha}: ${problemas.join('; ')}`)
      return
    }

    const chave = `${r.data.destino_slug}|${r.data.nome.toLowerCase()}`
    const anterior = vistos.get(chave)
    if (anterior) {
      erros.push(`Linha ${numeroLinha}: nome repetido no mesmo destino (igual à linha ${anterior})`)
      return
    }
    vistos.set(chave, numeroLinha)

    roteiros.push({
      codigo: r.data.codigo,
      destinoSlug: r.data.destino_slug,
      name: r.data.nome,
      description: r.data.descricao,
      price: r.data.preco_grupo_ref,
      capacity: r.data.capacidade_grupo,
      duration: r.data.duracao_horas,
      difficulty: r.data.dificuldade,
      highlights: [
        r.data.destaque_1,
        r.data.destaque_2,
        r.data.destaque_3,
        r.data.destaque_4,
      ].filter((d): d is string => Boolean(d)),
    })
  })

  return { roteiros, erros }
}
