import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'

const apiClient = vi.fn()
vi.mock('@/src/lib/api-client', () => ({ apiClient: (...a: unknown[]) => apiClient(...a) }))

import ViagensClient from './ViagensClient'
import type { BookingCardData } from '@/src/components/turista/BookingCard'

function reserva(id: string, packageName: string): BookingCardData {
  return {
    id,
    code: `c-${id}`,
    status: 'CONFIRMED',
    pax: 2,
    startsAt: '2027-01-04T11:00:00.000Z',
    packageName,
    tenantName: 'Agência',
  }
}

describe('ViagensClient — abas de viagens do turista', () => {
  beforeEach(() => apiClient.mockReset())

  it('aba "Próximas" vazia mostra o botão "Explorar roteiros" levando a /explorar', () => {
    render(<ViagensClient initialBookings={[]} />)

    expect(screen.getByText('Nenhuma viagem próxima')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Explorar roteiros' })).toHaveAttribute(
      'href',
      '/explorar',
    )
  })

  it('aba "Passadas" vazia não mostra botão', async () => {
    apiClient.mockResolvedValue({ ok: true, data: { data: [] } })
    render(<ViagensClient initialBookings={[]} />)

    fireEvent.click(screen.getByRole('tab', { name: 'Passadas' }))

    expect(await screen.findByText('Nenhuma viagem passada')).toBeInTheDocument()
    expect(apiClient).toHaveBeenCalledWith('/me/bookings?status=past&limit=20')
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('com reservas, cada card leva ao detalhe /minha-conta/viagens/{id}', () => {
    render(
      <ViagensClient
        initialBookings={[reserva('b1', 'Trilha do Pajaú'), reserva('b2', 'Boqueirão')]}
      />,
    )

    expect(screen.getByRole('link', { name: /Trilha do Pajaú/ })).toHaveAttribute(
      'href',
      '/minha-conta/viagens/b1',
    )
    expect(screen.getByRole('link', { name: /Boqueirão/ })).toHaveAttribute(
      'href',
      '/minha-conta/viagens/b2',
    )
    expect(screen.queryByText('Nenhuma viagem próxima')).not.toBeInTheDocument()
  })

  it('reservas carregadas ao trocar para "Passadas" também levam ao detalhe', async () => {
    apiClient.mockResolvedValue({ ok: true, data: { data: [reserva('b9', 'Pedra Furada')] } })
    render(<ViagensClient initialBookings={[]} />)

    fireEvent.click(screen.getByRole('tab', { name: 'Passadas' }))

    expect(await screen.findByRole('link', { name: /Pedra Furada/ })).toHaveAttribute(
      'href',
      '/minha-conta/viagens/b9',
    )
  })
})
