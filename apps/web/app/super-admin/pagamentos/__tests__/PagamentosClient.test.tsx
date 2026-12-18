import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import PagamentosClient from '../PagamentosClient'

const proxy = (path: string) => `/api/proxy?path=${encodeURIComponent(path)}`

// Formato de GET /admin/pix-bookings
const pixBooking = {
  id: 'ckabcdefgh0000000000xy9z12',
  tenantSlug: 'capi',
  customerName: 'Maria Turista',
  customerEmail: 'maria@example.com',
  customerPhone: '(61) 99999-0000',
  pax: 3,
  amount: 450,
  createdAt: '2026-12-18T12:00:00.000Z',
  expiresAt: '2026-12-19T00:00:00.000Z',
  packageName: 'Trilha da Pedra',
  slotStartsAt: '2027-01-04T11:00:00.000Z',
}

function mockFetch(bookings: unknown[], onPatch?: () => Response) {
  const fn = vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === 'PATCH') return onPatch ? onPatch() : Response.json({ ok: true })
    return Response.json({ bookings })
  })
  vi.stubGlobal('fetch', fn)
  return fn
}

async function abrirConfirmacao() {
  fireEvent.click(
    await screen.findByRole('button', { name: 'Confirmar pagamento da reserva XY9Z12' }),
  )
  const dialog = screen.getByRole('dialog')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Sim, o PIX caiu' }))
  return dialog
}

describe('PagamentosClient (super-admin)', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('lista os PIX pendentes com código, valor, turista e roteiro', async () => {
    const fn = mockFetch([pixBooking])
    render(<PagamentosClient />)

    expect(await screen.findByText('XY9Z12')).toBeInTheDocument()
    expect(fn).toHaveBeenCalledWith(proxy('/admin/pix-bookings'))
    expect(screen.getByText(/R\$\s450,00/)).toBeInTheDocument()
    expect(screen.getByText('Maria Turista')).toBeInTheDocument()
    expect(screen.getByText(/maria@example\.com · \(61\) 99999-0000/)).toBeInTheDocument()
    expect(screen.getByText(/Trilha da Pedra · 04\/01\/2027.* · 3 pessoas/)).toBeInTheDocument()
    expect(screen.getByText(/Criada em 18\/12\/2026.*Expira em 18\/12\/2026/)).toBeInTheDocument()
  })

  it('estado vazio', async () => {
    mockFetch([])
    render(<PagamentosClient />)
    expect(await screen.findByText('Nenhum PIX aguardando confirmação')).toBeInTheDocument()
  })

  it('confirmar chama o PATCH da agência dona e tira a reserva da lista', async () => {
    const fn = mockFetch([pixBooking])
    render(<PagamentosClient />)
    await abrirConfirmacao()

    await waitFor(() =>
      expect(screen.getByText('Nenhum PIX aguardando confirmação')).toBeInTheDocument(),
    )
    expect(fn).toHaveBeenCalledWith(
      proxy(`/tenants/capi/bookings/${pixBooking.id}/confirm`),
      expect.objectContaining({ method: 'PATCH' }),
    )
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('erro ao confirmar mostra a mensagem e mantém a reserva', async () => {
    mockFetch([pixBooking], () =>
      Response.json({ message: 'Reserva já expirou.' }, { status: 409 }),
    )
    render(<PagamentosClient />)
    const dialog = await abrirConfirmacao()

    expect(await within(dialog).findByText('Reserva já expirou.')).toBeInTheDocument()
    expect(screen.getByText('Maria Turista')).toBeInTheDocument()
  })

  it('erro sem mensagem da API usa texto em português', async () => {
    mockFetch([pixBooking], () => new Response('', { status: 500 }))
    render(<PagamentosClient />)
    const dialog = await abrirConfirmacao()

    expect(
      await within(dialog).findByText('Não foi possível confirmar o pagamento. Tente de novo.'),
    ).toBeInTheDocument()
  })

  it('falha ao carregar mostra erro com botão de tentar de novo', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 403 })),
    )
    render(<PagamentosClient />)
    expect(await screen.findByText('Erro ao carregar pagamentos.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
  })
})
