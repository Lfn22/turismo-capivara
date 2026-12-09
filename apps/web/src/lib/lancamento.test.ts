import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  parseLancamento,
  isPreLancamento,
  dataCurta,
  textoValores,
  textoDatas,
  lancamentoServidor,
} from './lancamento'

const ISO = '2026-12-18T00:00:00-03:00'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('lancamento helpers', () => {
  it('formata dd/MM no fuso de São Paulo', () => {
    const d = parseLancamento(ISO)!
    expect(dataCurta(d)).toBe('18/12')
    expect(textoValores(d)).toBe('Valores a partir de 18/12')
    expect(textoDatas(d)).toBe('Datas e reservas a partir de 18/12')
  })

  it('parse inválido devolve null e avisa', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(parseLancamento('18/12/2026')).toBeNull()
    expect(warn).toHaveBeenCalled()
  })

  it('parse ausente devolve null sem avisar', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(parseLancamento(null)).toBeNull()
    expect(parseLancamento(undefined)).toBeNull()
    expect(parseLancamento('')).toBeNull()
    expect(warn).not.toHaveBeenCalled()
  })

  it('avisa uma só vez por valor inválido', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    parseLancamento('lixo-repetido')
    parseLancamento('lixo-repetido')
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('isPreLancamento', () => {
    const d = parseLancamento(ISO)!
    expect(isPreLancamento(null)).toBe(false)
    expect(isPreLancamento(d, new Date('2026-12-17T23:00:00-03:00'))).toBe(true)
    expect(isPreLancamento(d, new Date('2026-12-18T00:01:00-03:00'))).toBe(false)
  })

  it('lancamentoServidor lê a env na hora da chamada', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-17T23:00:00-03:00'))
    vi.stubEnv('LANCAMENTO', ISO)
    expect(lancamentoServidor()).toEqual({
      preLancamento: true,
      textoValores: 'Valores a partir de 18/12',
      textoDatas: 'Datas e reservas a partir de 18/12',
    })
    vi.stubEnv('LANCAMENTO', '')
    expect(lancamentoServidor()).toEqual({
      preLancamento: false,
      textoValores: null,
      textoDatas: null,
    })
  })
})
