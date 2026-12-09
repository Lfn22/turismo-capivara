import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams('slotId=s1&packageId=p1'),
  useParams: () => ({ slug: 'agencia-x' }),
}))
vi.mock('@/src/components/ui/BookingForm', () => ({
  default: () => <div>formulario-de-reserva</div>,
}))

import ReservarPage from './page'
import { LancamentoProvider } from '@/src/components/providers/LancamentoProvider'

const FUTURO = '2099-12-18T00:00:00-03:00'
const PASSADO = '2020-01-01T00:00:00-03:00'

describe('/reservar — antes do lançamento', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  function renderPage(iso: string | null) {
    render(
      <LancamentoProvider iso={iso} preLancamentoInicial={iso === FUTURO}>
        <ReservarPage />
      </LancamentoProvider>,
    )
  }

  function stubFetch() {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 200 })),
    )
  }

  it('LANCAMENTO futuro: mostra o aviso e o botão Voltar, sem o formulário', async () => {
    stubFetch()
    renderPage(FUTURO)

    expect(await screen.findByText('Datas e reservas a partir de 18/12')).toBeInTheDocument()
    expect(
      screen.getByText('Estamos abrindo as reservas. Deixe seu contato e avisamos quando abrir.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Voltar/ })).toBeInTheDocument()
    expect(screen.queryByText('formulario-de-reserva')).not.toBeInTheDocument()
  })

  it('LANCAMENTO passado: mostra o formulário', async () => {
    stubFetch()
    renderPage(PASSADO)

    expect(await screen.findByText('formulario-de-reserva')).toBeInTheDocument()
    expect(screen.queryByText(/Datas e reservas a partir de/)).not.toBeInTheDocument()
  })
})
