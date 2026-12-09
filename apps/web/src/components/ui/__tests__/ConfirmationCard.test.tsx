import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { render, screen } from '@testing-library/react'
import ConfirmationCard from '../ConfirmationCard'

// O servidor (Railway) roda em UTC: o horário da saída tem de sair no de Brasília mesmo assim
const originalTz = process.env.TZ
beforeAll(() => {
  process.env.TZ = 'UTC'
})
afterAll(() => {
  process.env.TZ = originalTz
})

describe('ConfirmationCard — fuso', () => {
  it('mostra a saída no horário de São Paulo com o processo em UTC', () => {
    render(
      <ConfirmationCard
        booking={{
          id: 'cuid123abcdef',
          status: 'CONFIRMED',
          packageName: 'Trilha',
          // 12:00 UTC = 09:00 em São Paulo; 01:30 UTC do dia 11 = 22:30 do dia 10
          slotStartsAt: '2026-12-11T01:30:00.000Z',
          guestName: 'Ana',
          pax: 2,
          slug: 'capi',
        }}
      />,
    )
    expect(screen.getByText('22:30')).toBeInTheDocument()
    expect(screen.getByText(/10 de dezembro/)).toBeInTheDocument()
  })
})
