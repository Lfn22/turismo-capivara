import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'

const flags = vi.hoisted(() => ({ emBreve: false }))
vi.mock('@/src/lib/em-breve', () => ({
  get EM_BREVE() {
    return flags.emBreve
  },
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams('slotId=s1&packageId=p1'),
  useParams: () => ({ slug: 'agencia-x' }),
}))
vi.mock('@/src/components/ui/BookingForm', () => ({
  default: () => <div>formulario-de-reserva</div>,
}))

import ReservarPage from './page'

describe('/reservar — modo em breve', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    flags.emBreve = false
  })

  function stubFetch() {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 200 })),
    )
  }

  it('ligado: mostra o aviso e o botão Voltar, sem o formulário', async () => {
    flags.emBreve = true
    stubFetch()
    render(<ReservarPage />)

    expect(await screen.findByText('Reservas em breve')).toBeInTheDocument()
    expect(
      screen.getByText('Estamos abrindo as reservas. Deixe seu contato e avisamos quando abrir.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Voltar/ })).toBeInTheDocument()
    expect(screen.queryByText('formulario-de-reserva')).not.toBeInTheDocument()
  })

  it('desligado: mostra o formulário', async () => {
    stubFetch()
    render(<ReservarPage />)

    expect(await screen.findByText('formulario-de-reserva')).toBeInTheDocument()
    expect(screen.queryByText('Reservas em breve')).not.toBeInTheDocument()
  })
})
