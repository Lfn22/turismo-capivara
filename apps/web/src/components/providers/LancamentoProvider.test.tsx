import { describe, it, expect, vi, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { hydrateRoot } from 'react-dom/client'
import type { ReactNode } from 'react'
import { LancamentoProvider, useLancamento } from './LancamentoProvider'

const ISO = '2026-12-18T00:00:00-03:00'

function wrapper(iso: string | null) {
  return function W({ children }: { children: ReactNode }) {
    return <LancamentoProvider iso={iso}>{children}</LancamentoProvider>
  }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('useLancamento', () => {
  it('antes da data: preLancamento true com textos', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-17T23:00:00-03:00'))
    const { result } = renderHook(() => useLancamento(), { wrapper: wrapper(ISO) })
    expect(result.current).toEqual({
      preLancamento: true,
      textoValores: 'Valores a partir de 18/12',
      textoDatas: 'Datas e reservas a partir de 18/12',
    })
  })

  it('depois da data: preLancamento false', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-18T00:01:00-03:00'))
    const { result } = renderHook(() => useLancamento(), { wrapper: wrapper(ISO) })
    expect(result.current.preLancamento).toBe(false)
  })

  it('iso null ou sem provider: preLancamento false', () => {
    const a = renderHook(() => useLancamento(), { wrapper: wrapper(null) })
    expect(a.result.current).toEqual({ preLancamento: false, textoValores: null, textoDatas: null })
    const b = renderHook(() => useLancamento())
    expect(b.result.current.preLancamento).toBe(false)
  })

  it('hidrata com o valor do servidor e vira para o relógio depois de montar', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-18T00:01:00-03:00'))
    function Texto() {
      const { preLancamento } = useLancamento()
      return <p>{preLancamento ? 'antes' : 'depois'}</p>
    }
    const app = (
      <LancamentoProvider iso={ISO} preLancamentoInicial={true}>
        <Texto />
      </LancamentoProvider>
    )
    const html = renderToString(app)
    expect(html).toContain('antes')

    const container = document.createElement('div')
    container.innerHTML = html
    document.body.appendChild(container)
    const erros = vi.spyOn(console, 'error').mockImplementation(() => {})
    let root!: ReturnType<typeof hydrateRoot>
    await act(async () => {
      root = hydrateRoot(container, app)
    })
    expect(container.textContent).toBe('depois')
    expect(erros).not.toHaveBeenCalled()
    erros.mockRestore()
    act(() => root.unmount())
    container.remove()
  })
})
