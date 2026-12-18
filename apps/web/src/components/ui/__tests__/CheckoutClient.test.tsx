import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'

vi.mock('react-qr-code', () => ({ default: () => null }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))

import CheckoutClient from '../CheckoutClient'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('CheckoutClient', () => {
  it('mostra o mesmo código de 6 caracteres que "Minha reserva" aceita', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              id: 'ckabcdefgh0000000000xy9z12',
              status: 'CONFIRMED',
              pax: 2,
              expiresAt: null,
              qrCode: null,
              paymentUrl: null,
              slot: { startsAt: '2027-01-04T11:00:00.000Z', package: { name: 'Trilha' } },
            }),
            { status: 200 },
          ),
      ),
    )

    render(<CheckoutClient slug="capi" bookingId="ckabcdefgh0000000000xy9z12" email="a@b.com" />)

    expect(await screen.findByText('XY9Z12')).toBeInTheDocument()
    expect(screen.queryByText('CKABCDEF')).toBeNull()
  })

  it('mostra a quantidade de guias da reserva', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              id: 'ckabcdefgh0000000000xy9z12',
              status: 'CONFIRMED',
              pax: 12,
              guides: 2,
              isPrivate: false,
              amount: 300,
              expiresAt: null,
              qrCode: null,
              paymentUrl: null,
              slot: { startsAt: '2027-01-04T11:00:00.000Z', package: { name: 'Trilha' } },
            }),
            { status: 200 },
          ),
      ),
    )

    render(<CheckoutClient slug="capi" bookingId="ckabcdefgh0000000000xy9z12" email="a@b.com" />)

    expect(await screen.findByText(/12 pessoas · 2 guias/)).toBeInTheDocument()
  })

  describe('textos do pagamento', () => {
    const pendente = {
      id: 'ckabcdefgh0000000000xy9z12',
      status: 'PENDING',
      pax: 2,
      expiresAt: new Date(Date.now() + 12 * 3600_000).toISOString(),
      qrCode: 'pix-copia-e-cola',
      slot: { startsAt: '2027-01-04T11:00:00.000Z', package: { name: 'Trilha' } },
    }

    function stubBooking(body: unknown) {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response(JSON.stringify(body), { status: 200 })),
      )
    }

    it('PIX fixo: aviso de confirmação manual em até 12 horas, sem Mercado Pago', async () => {
      stubBooking({ ...pendente, paymentUrl: null, pixFixo: true })
      render(<CheckoutClient slug="capi" bookingId={pendente.id} email="a@b.com" />)

      expect(await screen.findByText('Pague via PIX')).toBeInTheDocument()
      expect(screen.getByText('pix-copia-e-cola')).toBeInTheDocument()
      expect(screen.getByText(/PIX direto para a CAPI.*em até 12 horas/)).toBeInTheDocument()
      expect(screen.getByText(/a confirmação não é automática/)).toBeInTheDocument()
      expect(screen.queryByText(/Mercado Pago/)).toBeNull()
      expect(screen.queryByRole('link', { name: /página de pagamento/i })).toBeNull()
      // Contagem de 12 h mostra as horas
      expect(await screen.findByText(/Expira em 1[12]:\d{2}:\d{2}/)).toBeInTheDocument()
    })

    it('sem PIX fixo: mantém Mercado Pago e o link de pagamento', async () => {
      stubBooking({
        ...pendente,
        expiresAt: new Date(Date.now() + 20 * 60_000).toISOString(),
        paymentUrl: 'https://mp/pay',
      })
      render(<CheckoutClient slug="capi" bookingId={pendente.id} email="a@b.com" />)

      expect(await screen.findByText('Pagamento processado pelo Mercado Pago')).toBeInTheDocument()
      expect(screen.getByText('Aguardando confirmação do pagamento…')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: /página de pagamento/i })).toHaveAttribute(
        'href',
        'https://mp/pay',
      )
      expect(screen.queryByText(/12 horas/)).toBeNull()
      expect(await screen.findByText(/^Expira em \d{1,2}:\d{2}$/)).toBeInTheDocument()
    })
  })

  describe('falha no polling de status', () => {
    const pending = {
      id: 'ckabcdefgh0000000000xy9z12',
      status: 'PENDING',
      pax: 2,
      expiresAt: new Date(Date.now() + 20 * 60_000).toISOString(),
      qrCode: 'pix-code',
      paymentUrl: null,
      slot: { startsAt: '2027-01-04T11:00:00.000Z', package: { name: 'Trilha' } },
    }

    async function renderComPollingFalho(firstPoll: () => Promise<Response> | Response) {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(new Response(JSON.stringify(pending), { status: 200 }))
        .mockImplementationOnce(async () => firstPoll())
        .mockImplementation(
          async () => new Response(JSON.stringify({ status: 'CONFIRMED' }), { status: 200 }),
        )
      vi.stubGlobal('fetch', fetchMock)

      render(<CheckoutClient slug="capi" bookingId={pending.id} email="a@b.com" />)
      await screen.findByText('Pague via PIX')
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5000)
      })
    }

    it('resposta com erro mostra aviso e o botão atualiza o status', async () => {
      await renderComPollingFalho(() => new Response('{}', { status: 429 }))

      expect(await screen.findByText('Não conseguimos atualizar o status')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Atualizar status' }))
      expect(await screen.findByText('Pagamento confirmado!')).toBeInTheDocument()
      expect(screen.queryByText('Não conseguimos atualizar o status')).toBeNull()
    })

    it('erro de rede no polling também mostra o aviso', async () => {
      await renderComPollingFalho(() => {
        throw new TypeError('network')
      })

      expect(await screen.findByText('Não conseguimos atualizar o status')).toBeInTheDocument()
    })
  })
})
