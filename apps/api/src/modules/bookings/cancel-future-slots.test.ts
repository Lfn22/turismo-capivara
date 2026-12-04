import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../database', () => ({
  default: {
    departureSlot: { findMany: vi.fn(), updateMany: vi.fn() },
    booking: { findMany: vi.fn(), count: vi.fn() },
  },
}))
vi.mock('./cancel-booking', () => ({ cancelBooking: vi.fn() }))
vi.mock('../notifications/booking-events', () => ({
  notifyBookingEvent: vi.fn().mockResolvedValue(undefined),
}))
const send = vi.fn().mockResolvedValue({})
vi.mock('../../shared/email', () => ({
  getResend: vi.fn(() => ({ emails: { send } })),
  getEmailFrom: vi.fn(() => 'CAPI <x@y>'),
}))

import prisma from '../../database'
import { cancelBooking } from './cancel-booking'
import { cancelFutureSlots } from './cancel-future-slots'
import { notifyBookingEvent } from '../notifications/booking-events'
import { AppError } from '../../shared/errors/AppError'

const db = prisma as any
const log = { warn: vi.fn(), error: vi.fn() } as any

const booking = (id: string, status: string) => ({
  id,
  status,
  slotId: 's1',
  pax: 1,
  paymentId: `mp-${id}`,
  customerName: 'Ana',
  customerEmail: 'ana@x.com',
})

beforeEach(() => {
  vi.clearAllMocks()
  db.departureSlot.findMany.mockResolvedValue([
    {
      id: 's1',
      status: 'FULL',
      startsAt: new Date('2027-01-04T11:00:00Z'),
      package: { name: 'Trilha' },
    },
  ])
  db.departureSlot.updateMany.mockResolvedValue({ count: 1 })
  db.booking.findMany.mockResolvedValue([booking('b1', 'CONFIRMED'), booking('b2', 'PENDING')])
  db.booking.count.mockResolvedValue(0)
  ;(cancelBooking as any).mockResolvedValue(undefined)
})

describe('cancelFutureSlots', () => {
  it('cancela (com estorno) cada reserva ativa e avisa o cliente', async () => {
    const res = await cancelFutureSlots({ packageId: 'p1' }, log)

    expect(cancelBooking).toHaveBeenCalledTimes(2)
    expect(send).toHaveBeenCalledTimes(2)
    expect(send.mock.calls[0][0].text).toMatch(/estornado/)
    expect(res).toEqual({ slotsCancelled: 1, bookingsCancelled: 2 })

    const where = db.departureSlot.findMany.mock.calls[0][0].where
    expect(where).toMatchObject({ packageId: 'p1' })
    expect(where.startsAt.gt).toBeInstanceOf(Date)
  })

  it('fecha os horários antes de cancelar qualquer reserva', async () => {
    await cancelFutureSlots({ packageId: 'p1' }, log)
    expect(db.departureSlot.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
      (cancelBooking as any).mock.invocationCallOrder[0],
    )
    expect(db.booking.findMany.mock.invocationCallOrder[0]).toBeGreaterThan(
      db.departureSlot.updateMany.mock.invocationCallOrder[0],
    )
    expect(db.departureSlot.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['s1'] }, status: { in: ['OPEN', 'FULL'] } },
      data: { status: 'CANCELLED' },
    })
  })

  it('inclui horário futuro já CANCELLED que ainda tem reserva ativa', async () => {
    await cancelFutureSlots({ packageId: 'p1' }, log)
    expect(db.departureSlot.findMany.mock.calls[0][0].where.OR).toEqual([
      { status: { in: ['OPEN', 'FULL'] } },
      { status: 'CANCELLED', bookings: { some: { status: { in: ['PENDING', 'CONFIRMED'] } } } },
    ])
  })

  it('estorno falhou → tenta as demais e só no fim devolve 502 com a contagem', async () => {
    ;(cancelBooking as any).mockRejectedValueOnce(new AppError('estorno', 502))
    db.booking.count.mockResolvedValue(1)
    await expect(cancelFutureSlots({ packageId: 'p1' }, log)).rejects.toMatchObject({
      statusCode: 502,
      message:
        'Não foi possível cancelar 1 reserva(s). As demais foram canceladas; repita a ação para concluir.',
    })
    expect(cancelBooking).toHaveBeenCalledTimes(2)
    expect(db.booking.count).toHaveBeenCalledWith({
      where: { slotId: { in: ['s1'] }, status: { in: ['PENDING', 'CONFIRMED'] } },
    })
  })

  it('reserva paga no meio (409) e ainda ativa → 502, repetir conclui', async () => {
    ;(cancelBooking as any).mockRejectedValueOnce(new AppError('mudou', 409))
    db.booking.count.mockResolvedValue(1)
    await expect(cancelFutureSlots({ packageId: 'p1' }, log)).rejects.toMatchObject({
      statusCode: 502,
    })
  })

  it('reserva que outra operação já cancelou (409) não segura a ação', async () => {
    ;(cancelBooking as any).mockRejectedValueOnce(new AppError('mudou', 409))
    db.booking.count.mockResolvedValue(0)
    await expect(cancelFutureSlots({ packageId: 'p1' }, log)).resolves.toEqual({
      slotsCancelled: 1,
      bookingsCancelled: 1,
    })
  })

  it('reserva cujo estorno falhou não recebe e-mail nem notificação', async () => {
    ;(cancelBooking as any).mockRejectedValueOnce(new AppError('estorno', 502))
    await cancelFutureSlots({ packageId: 'p1' }, log).catch(() => {})
    expect(send).toHaveBeenCalledTimes(1)
    expect(notifyBookingEvent).toHaveBeenCalledTimes(1)
  })

  it('reserva confirmada manualmente (sem paymentId) não diz que houve estorno', async () => {
    db.booking.findMany.mockResolvedValue([{ ...booking('b1', 'CONFIRMED'), paymentId: null }])
    await cancelFutureSlots({ packageId: 'p1' }, log)
    expect(send).toHaveBeenCalledTimes(1)
    expect(send.mock.calls[0][0].text).not.toMatch(/estornado/)
  })

  it('sem datas futuras não faz nada', async () => {
    db.departureSlot.findMany.mockResolvedValue([])
    expect(await cancelFutureSlots({ packageId: 'p1' }, log)).toEqual({
      slotsCancelled: 0,
      bookingsCancelled: 0,
    })
    expect(db.departureSlot.updateMany).not.toHaveBeenCalled()
    expect(cancelBooking).not.toHaveBeenCalled()
  })
})
