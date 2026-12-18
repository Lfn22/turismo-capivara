import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../../database', () => ({
  default: {
    booking: { findUnique: vi.fn() },
    user: { findMany: vi.fn() },
  },
}))
vi.mock('../notifications.service', () => ({ notify: vi.fn() }))
const send = vi.hoisted(() => vi.fn())
vi.mock('../../../shared/email', () => ({
  getResend: () => ({ emails: { send } }),
  getEmailFrom: () => 'CAPI <teste@site.example>',
}))

import prisma from '../../../database'
import { notify } from '../notifications.service'
import { notifyManualRefund, notifyPixFixoPending } from '../payment-events'

const db = prisma as any
const log = { warn: vi.fn() } as any

const bookingRow = {
  id: 'ckbooking123456',
  code: '123456',
  amount: 300,
  status: 'PENDING',
  customerName: 'Maria Turista',
  customerEmail: 'maria@exemplo.com',
  customerPhone: '86999990000',
  slot: { package: { name: 'Pedra Furada' } },
}

beforeEach(() => {
  vi.clearAllMocks()
  send.mockResolvedValue({ data: { id: 'm1' }, error: null })
  db.booking.findUnique.mockResolvedValue(bookingRow)
  db.user.findMany.mockResolvedValue([{ id: 'sa1', email: 'sa@capi.example' }])
})

describe('notifyPixFixoPending', () => {
  it('avisa só os SUPER_ADMIN no app e por e-mail, com valor, roteiro, turista e link', async () => {
    await notifyPixFixoPending(log, 'ckbooking123456')

    expect(db.user.findMany).toHaveBeenCalledWith({
      where: { role: 'SUPER_ADMIN' },
      select: { id: true, email: true },
    })
    expect(notify).toHaveBeenCalledWith({
      userIds: ['sa1'],
      type: 'payment.pix-fixo-pending',
      title: 'Novo PIX aguardando confirmação',
      body: 'R$ 300,00 · Pedra Furada · Maria Turista',
      link: '/super-admin/pagamentos',
    })
    expect(send).toHaveBeenCalledTimes(1)
    const mail = send.mock.calls[0][0]
    expect(mail.to).toEqual(['sa@capi.example'])
    expect(mail.subject).toBe('Novo PIX aguardando confirmação — CAPI')
    expect(mail.text).toContain('R$ 300,00')
    expect(mail.text).toContain('Pedra Furada')
    expect(mail.text).toContain('Maria Turista')
    expect(mail.text).toContain('/super-admin/pagamentos')
  })

  it('nunca lança: falha vira aviso no log', async () => {
    db.booking.findUnique.mockRejectedValue(new Error('db fora'))
    await expect(notifyPixFixoPending(log, 'b1')).resolves.toBeUndefined()
    expect(log.warn).toHaveBeenCalled()
  })
})

describe('notifyManualRefund', () => {
  it('avisa o valor a devolver, o código e os contatos do turista', async () => {
    await notifyManualRefund(log, 'ckbooking123456', 150)

    expect(notify).toHaveBeenCalledWith({
      userIds: ['sa1'],
      type: 'payment.manual-refund',
      title: 'Reembolso manual pendente',
      body: 'R$ 150,00 · reserva 123456 · Maria Turista · maria@exemplo.com · 86999990000',
      link: '/super-admin/pagamentos',
    })
    const mail = send.mock.calls[0][0]
    expect(mail.subject).toBe('Reembolso manual pendente — CAPI')
    for (const s of ['R$ 150,00', '123456', 'Maria Turista', 'maria@exemplo.com', '86999990000'])
      expect(mail.text).toContain(s)
  })

  it('sem valor informado devolve o total da reserva', async () => {
    await notifyManualRefund(log, 'ckbooking123456')
    expect((notify as any).mock.calls[0][0].body).toContain('R$ 300,00')
  })

  it('valor zero ou reserva sem valor: não avisa', async () => {
    await notifyManualRefund(log, 'ckbooking123456', 0)
    db.booking.findUnique.mockResolvedValue({ ...bookingRow, amount: null })
    await notifyManualRefund(log, 'ckbooking123456')
    expect(notify).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it('nunca lança: falha vira aviso no log', async () => {
    ;(notify as any).mockRejectedValue(new Error('db fora'))
    await expect(notifyManualRefund(log, 'b1', 10)).resolves.toBeUndefined()
    expect(log.warn).toHaveBeenCalled()
  })
})
