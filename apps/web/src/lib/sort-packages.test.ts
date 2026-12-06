import { describe, it, expect } from 'vitest'
import { sortPhotosFirstOldest } from './sort-packages'

type P = { id: string; photo: string | null; createdAt?: string }

const sort = (items: P[]) =>
  sortPhotosFirstOldest(
    items,
    (p) => Boolean(p.photo),
    (p) => p.createdAt,
  ).map((p) => p.id)

describe('sortPhotosFirstOldest', () => {
  it('coloca os com foto primeiro, do mais antigo para o mais novo', () => {
    expect(
      sort([
        { id: 'semfoto-velho', photo: null, createdAt: '2026-01-01' },
        { id: 'foto-novo', photo: 'a.jpg', createdAt: '2026-06-01' },
        { id: 'semfoto-novo', photo: null, createdAt: '2026-07-01' },
        { id: 'foto-velho', photo: 'b.jpg', createdAt: '2026-02-01' },
      ]),
    ).toEqual(['foto-velho', 'foto-novo', 'semfoto-velho', 'semfoto-novo'])
  })

  it('roteiro sem data vai para o fim do seu grupo', () => {
    expect(
      sort([
        { id: 'sem-data', photo: 'a.jpg' },
        { id: 'com-data', photo: 'b.jpg', createdAt: '2026-03-01' },
      ]),
    ).toEqual(['com-data', 'sem-data'])
  })
})
