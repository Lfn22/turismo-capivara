import { afterEach, describe, expect, it, vi } from 'vitest'
import { getLancamento, isPreLancamento, semPrecoEDatas } from './lancamento'

describe('lancamento', () => {
  const original = process.env.LANCAMENTO
  afterEach(() => {
    if (original === undefined) delete process.env.LANCAMENTO
    else process.env.LANCAMENTO = original
    vi.restoreAllMocks()
  })

  it('ausente: já lançado', () => {
    delete process.env.LANCAMENTO
    expect(getLancamento()).toBeNull()
    expect(isPreLancamento()).toBe(false)
  })

  it('um segundo antes da data: pré-lançamento', () => {
    process.env.LANCAMENTO = '2026-12-18T00:00:00-03:00'
    expect(isPreLancamento(new Date('2026-12-17T23:59:59-03:00'))).toBe(true)
  })

  it('na data exata: já lançado', () => {
    process.env.LANCAMENTO = '2026-12-18T00:00:00-03:00'
    expect(isPreLancamento(new Date('2026-12-18T00:00:00-03:00'))).toBe(false)
  })

  it('inválida: null, não bloqueia e avisa', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    process.env.LANCAMENTO = '18/12/2026'
    expect(getLancamento()).toBeNull()
    expect(isPreLancamento()).toBe(false)
    expect(warn).toHaveBeenCalled()
    expect(String(warn.mock.calls[0][0])).toContain('LANCAMENTO inválida')
  })

  it('inválida repetida: avisa uma vez só', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    process.env.LANCAMENTO = 'data-torta'
    getLancamento()
    getLancamento()
    expect(warn).toHaveBeenCalledTimes(1)
  })

  describe('semPrecoEDatas', () => {
    const entrada = { id: 'a', price: 10, extraGuidePrice: null, departureSlots: [] }

    it('antes da data: tira preço e datas', () => {
      process.env.LANCAMENTO = '2026-12-18T00:00:00-03:00'
      expect(semPrecoEDatas(entrada, new Date('2026-12-10T00:00:00-03:00'))).toEqual({ id: 'a' })
    })

    it('depois da data: devolve o mesmo objeto', () => {
      process.env.LANCAMENTO = '2026-12-18T00:00:00-03:00'
      expect(semPrecoEDatas(entrada, new Date('2026-12-19T00:00:00-03:00'))).toBe(entrada)
    })
  })
})
