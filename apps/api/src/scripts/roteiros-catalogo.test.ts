import { describe, it, expect } from 'vitest'
import { parseCatalogo } from './roteiros-catalogo'

const CABECALHO = [
  'codigo',
  'destino_slug',
  'nome',
  'descricao',
  'preco_grupo_ref',
  'capacidade_grupo',
  'duracao_horas',
  'dificuldade',
  'destaque_1',
  'destaque_2',
  'destaque_3',
  'destaque_4',
  'status',
]

function linha(sobrescreve: Record<string, unknown> = {}) {
  const base: Record<string, unknown> = {
    codigo: 'SC-01',
    destino_slug: 'serra-da-capivara',
    nome: 'Clássico da Pedra Furada',
    descricao: 'O cartão-postal do parque em meio dia.',
    preco_grupo_ref: 330,
    capacidade_grupo: 8,
    duracao_horas: 4,
    dificuldade: 'Fácil',
    destaque_1: 'Paredão do Boqueirão',
    destaque_2: 'Pedra Furada',
    destaque_3: '',
    destaque_4: null,
    status: 'rascunho',
    ...sobrescreve,
  }
  return CABECALHO.map((c) => base[c] as string | number | null)
}

describe('parseCatalogo', () => {
  it('converte uma linha válida', () => {
    const { roteiros, erros } = parseCatalogo([CABECALHO, linha()])
    expect(erros).toEqual([])
    expect(roteiros).toEqual([
      {
        codigo: 'SC-01',
        destinoSlug: 'serra-da-capivara',
        name: 'Clássico da Pedra Furada',
        description: 'O cartão-postal do parque em meio dia.',
        price: 330,
        capacity: 8,
        duration: 4,
        difficulty: 'EASY',
        highlights: ['Paredão do Boqueirão', 'Pedra Furada'],
      },
    ])
  })

  it('aceita números vindos como texto e as três dificuldades', () => {
    const { roteiros, erros } = parseCatalogo([
      CABECALHO,
      linha({ preco_grupo_ref: '300', capacidade_grupo: '4', dificuldade: 'Moderado' }),
      linha({ nome: 'Outro', dificuldade: 'Difícil' }),
    ])
    expect(erros).toEqual([])
    expect(roteiros.map((r) => [r.price, r.capacity, r.difficulty])).toEqual([
      [300, 4, 'MODERATE'],
      [330, 8, 'HARD'],
    ])
  })

  it('linha inválida vira erro com o número da linha e não entra', () => {
    const { roteiros, erros } = parseCatalogo([
      CABECALHO,
      linha({ preco_grupo_ref: '', dificuldade: 'Radical' }),
    ])
    expect(roteiros).toEqual([])
    expect(erros).toHaveLength(1)
    expect(erros[0]).toMatch(/^Linha 2: /)
    expect(erros[0]).toContain('preco_grupo_ref')
    expect(erros[0]).toContain('dificuldade')
  })

  it('nome repetido no mesmo destino é erro', () => {
    const { roteiros, erros } = parseCatalogo([CABECALHO, linha(), linha({ codigo: 'SC-99' })])
    expect(roteiros).toHaveLength(1)
    expect(erros).toEqual(['Linha 3: nome repetido no mesmo destino (igual à linha 2)'])
  })

  it('ignora linhas em branco e planilha vazia', () => {
    expect(parseCatalogo([CABECALHO, CABECALHO.map(() => null)])).toEqual({
      roteiros: [],
      erros: [],
    })
    expect(parseCatalogo([])).toEqual({ roteiros: [], erros: ['Planilha vazia'] })
  })
})
