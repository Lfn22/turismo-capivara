/**
 * Arquivo salvo fora de UTF-8 vira o caractere U+FFFD na tela (aconteceu no rodapé da home).
 * Falha se algum fonte tiver bytes inválidos em UTF-8 ou o caractere de substituição U+FFFD.
 */
import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = join(__dirname, '..', '..')
const DIRS = ['src', 'prisma']
const EXT = /\.(tsx?|jsx?|json|md|sql|prisma)$/

function walk(dir: string): string[] {
  let out: string[] = []
  let entries: string[]
  try {
    entries = readdirSync(dir)
  } catch {
    return out
  }
  for (const name of entries) {
    if (name === 'node_modules' || name.startsWith('.')) continue
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out = out.concat(walk(full))
    else if (EXT.test(name)) out.push(full)
  }
  return out
}

describe('codificação dos fontes da API', () => {
  it('todos os arquivos são UTF-8 válido e sem U+FFFD', () => {
    const decoder = new TextDecoder('utf-8', { fatal: true })
    const problemas: string[] = []
    for (const file of DIRS.flatMap((d) => walk(join(ROOT, d)))) {
      const rel = relative(ROOT, file)
      let text: string
      try {
        text = decoder.decode(readFileSync(file))
      } catch {
        problemas.push(`${rel}: não é UTF-8 válido`)
        continue
      }
      text.split('\n').forEach((linha, i) => {
        if (linha.includes('\uFFFD')) problemas.push(`${rel}:${i + 1}: contém "\uFFFD"`)
      })
    }
    expect(problemas).toEqual([])
  })
})
