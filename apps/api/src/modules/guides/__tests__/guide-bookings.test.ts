import { describe, it, expect, vi, beforeEach, beforeAll, afterAll } from 'vitest'

vi.mock('../../../database', () => ({
  default: {
    tenant: { findUnique: vi.fn() },
    user: { findUnique: vi.fn() },
    guideProfile: { findUnique: vi.fn() },
    booking: { findMany: vi.fn() },
  },
}))

import { buildApp } from '../../../__tests__/helpers/build-app'
import { guidesRoutes } from '../guides.routes'
import prisma from '../../../database'

const db = prisma as any
const app = buildApp(guidesRoutes)

beforeAll(() => app.ready())
afterAll(() => app.close())
beforeEach(() => {
  vi.resetAllMocks()
  db.tenant.findUnique.mockResolvedValue({ id: 't1', slug: 'agencia' })
  db.user.findUnique.mockResolvedValue({ role: 'CONDUTOR', approvalStatus: 'APPROVED' })
  db.guideProfile.findUnique.mockResolvedValue({ id: 'gp1' })
  db.booking.findMany.mockResolvedValue([
    {
      id: 'b1',
      customerName: 'Ana',
      customerCpfHash: 'h',
      customerPhone: '1',
      cancelToken: 'secret',
      idempotencyKey: 'k',
      paymentId: 'mp-1',
      paymentUrl: 'https://pix/abc',
      slot: { package: { id: 'p1' } },
    },
  ])
})

function auth() {
  const t = app.jwt.sign({
    sub: 'u1',
    role: 'CONDUTOR',
    tenantId: 't1',
    name: 'G',
    approvalStatus: 'APPROVED',
  })
  return { authorization: `Bearer ${t}` }
}

describe('GET /tenants/:slug/guides/me/bookings', () => {
  it('reservas dos horários do guia em qualquer agência; do roteiro que conduz, só as de horários sem guia', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/tenants/agencia/guides/me/bookings',
      headers: auth(),
    })

    expect(res.statusCode).toBe(200)
    const args = db.booking.findMany.mock.calls[0][0]
    expect(args.where).toEqual({
      OR: [
        { slot: { guideId: 'gp1' } },
        { slot: { guideId: null, package: { conductorId: 'u1' } } },
      ],
    })
    // O painel precisa do slug da agência dona para confirmar/cancelar
    expect(args.include.tenant).toEqual({ select: { slug: true, name: true } })
  })

  it('não expõe CPF, telefone, token de cancelamento nem chave de idempotência', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/tenants/agencia/guides/me/bookings',
      headers: auth(),
    })
    const b = res.json().bookings[0]
    // Pagamento também fica de fora: o guia pode ser de outra agência
    for (const k of [
      'customerCpfHash',
      'customerPhone',
      'cancelToken',
      'idempotencyKey',
      'paymentId',
      'paymentUrl',
    ]) {
      expect(b).not.toHaveProperty(k)
    }
  })

  it('pixFixo: código PIX sem cobrança do Mercado Pago (o painel esconde "Confirmar")', async () => {
    db.booking.findMany.mockResolvedValue([
      { id: 'b1', paymentId: null, qrCode: '000201', slot: { package: { id: 'p1' } } },
      { id: 'b2', paymentId: 'mp-1', qrCode: 'qr', slot: { package: { id: 'p1' } } },
    ])
    const res = await app.inject({
      method: 'GET',
      url: '/tenants/agencia/guides/me/bookings',
      headers: auth(),
    })
    const [b1, b2] = res.json().bookings
    expect(b1.pixFixo).toBe(true)
    expect(b2.pixFixo).toBe(false)
  })
})
