/**
 * bookings-create.test.ts
 *
 * Testes de integração para POST /tenants/:slug/bookings
 * Cobre: happy path, idempotência, slot inválido, capacidade, falha de pagamento + compensação
 */
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest'

// hashCpf requires CPF_SECRET — set before any import that triggers the module
process.env.CPF_SECRET = 'test-cpf-secret-for-tests'
import type { Mock } from 'vitest'
import { Prisma } from '@prisma/client'
import { buildApp } from './helpers/build-app'
import { bookingsRoutes } from '../modules/bookings/bookings.routes'
import { selfServiceBodySchema } from '../modules/bookings/bookings.schemas'

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
vi.mock('../services/payment.service', () => ({
  createPixPayment: vi.fn(),
}))

vi.mock('../shared/email', () => ({
  getResend: vi.fn(() => null),
}))

vi.mock('../modules/notifications/booking-events', () => ({
  notifyBookingEvent: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('../modules/notifications/payment-events', () => ({
  notifyPixFixoPending: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('../database', () => ({
  default: {
    tenant: { findUnique: vi.fn() },
    booking: { findUnique: vi.fn(), update: vi.fn(), count: vi.fn() },
    departureSlot: { update: vi.fn() },
    tourPackage: { findFirst: vi.fn() },
    auditLog: { create: vi.fn().mockResolvedValue({}) },
    $transaction: vi.fn(),
  },
}))

import prisma from '../database'
import * as paymentService from '../services/payment.service'
import { notifyBookingEvent } from '../modules/notifications/booking-events'
import { notifyPixFixoPending } from '../modules/notifications/payment-events'

const db = prisma as unknown as {
  tenant: { findUnique: Mock }
  booking: { findUnique: Mock; update: Mock; count: Mock }
  departureSlot: { update: Mock }
  tourPackage: { findFirst: Mock }
  $transaction: Mock
}

const mockCreatePixPayment = paymentService.createPixPayment as Mock

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------
// approvalStatus é exigido pelo gate DATA-02 na rota — sem ele toda request vira 403
const TENANT = { id: 'tenant-1', slug: 'capivara', approvalStatus: 'APPROVED' }
const SLOT_ID = 'slot-1'
const FUTURE_DATE = new Date(Date.now() + 48 * 60 * 60 * 1000)

const OPEN_SLOT = {
  id: SLOT_ID,
  booked: 0,
  capacity: 5,
  status: 'OPEN',
  packageId: 'pkg-1',
  tenantId: TENANT.id,
  active: true,
  publishedAt: new Date('2026-01-01'),
  startsAt: FUTURE_DATE,
  maxGuides: 1,
  price: '150.00',
  extraGuidePrice: null as string | null,
}

const BOOKING_PENDING = {
  id: 'booking-abc',
  tenantId: TENANT.id,
  slotId: SLOT_ID,
  customerName: 'João Turista',
  customerEmail: 'joao@example.com',
  customerPhone: '11999999999',
  customerCpfHash: 'hash',
  pax: 2,
  status: 'PENDING',
  expiresAt: FUTURE_DATE,
  createdAt: new Date(),
  idempotencyKey: null,
  paymentId: null,
  paymentUrl: null,
  qrCode: null,
}

const PKG = {
  price: '150.00',
  name: 'Trilha da Pedra Furada',
  conductor: null,
  departureSlots: [{ startsAt: FUTURE_DATE }],
}

const PAYMENT_RESULT = {
  paymentId: 'mp-123',
  paymentUrl: 'https://payment.url/mp-123',
  qrCode: 'pix-qr-code-string',
}

const BOOKING_WITH_PAYMENT = {
  ...BOOKING_PENDING,
  paymentId: PAYMENT_RESULT.paymentId,
  paymentUrl: PAYMENT_RESULT.paymentUrl,
  qrCode: PAYMENT_RESULT.qrCode,
  cancelToken: 'mock-cancel-token',
  cancelTokenExpiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
}

const VALID_BODY = {
  slotId: SLOT_ID,
  customerName: 'João Turista',
  customerEmail: 'joao@example.com',
  customerPhone: '11999999999',
  // Precisa passar em isValidCPF (dígitos verificadores), não só no regex de 11 dígitos.
  customerCpf: '52998224725',
  pax: 2,
}

// ---------------------------------------------------------------------------
// App setup
// ---------------------------------------------------------------------------
const app = buildApp(bookingsRoutes)

beforeAll(() => app.ready())
afterAll(() => app.close())

beforeEach(() => {
  vi.clearAllMocks()
  db.tenant.findUnique.mockResolvedValue(TENANT)
  db.booking.findUnique.mockResolvedValue(null) // sem idempotência por padrão
  db.booking.count.mockResolvedValue(0) // rate limit: sem bookings recentes
})

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
let lastBookingCreate: Mock

function mockCreateTransaction() {
  db.$transaction.mockImplementation(async (fn: Function) => {
    lastBookingCreate = vi.fn().mockResolvedValue(BOOKING_PENDING)
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([OPEN_SLOT]),
      departureSlot: { update: vi.fn().mockResolvedValue({}) },
      booking: { create: lastBookingCreate },
    }
    return fn(tx)
  })
}

// ---------------------------------------------------------------------------
// Testes
// ---------------------------------------------------------------------------

describe('POST /tenants/:slug/bookings', () => {
  describe('happy path', () => {
    it('retorna 201 com dados de pagamento PIX', async () => {
      mockCreateTransaction()
      db.tourPackage.findFirst.mockResolvedValue(PKG)
      mockCreatePixPayment.mockResolvedValue(PAYMENT_RESULT)
      db.booking.update.mockResolvedValue(BOOKING_WITH_PAYMENT)

      const res = await app.inject({
        method: 'POST',
        url: `/tenants/${TENANT.slug}/bookings`,
        payload: VALID_BODY,
      })

      expect(res.statusCode).toBe(201)
      const body = res.json()
      expect(body.id).toBe(BOOKING_WITH_PAYMENT.id)
      expect(body.paymentId).toBe(PAYMENT_RESULT.paymentId)
      expect(body.qrCode).toBe(PAYMENT_RESULT.qrCode)
      expect(body.status).toBe('PENDING')
    })

    it('não expõe customerCpfHash nem customerPhone na resposta', async () => {
      mockCreateTransaction()
      db.tourPackage.findFirst.mockResolvedValue(PKG)
      mockCreatePixPayment.mockResolvedValue(PAYMENT_RESULT)
      db.booking.update.mockResolvedValue(BOOKING_WITH_PAYMENT)

      const res = await app.inject({
        method: 'POST',
        url: `/tenants/${TENANT.slug}/bookings`,
        payload: VALID_BODY,
      })

      const body = res.json()
      expect(body).not.toHaveProperty('customerCpfHash')
      expect(body).not.toHaveProperty('customerPhone')
    })

    it('grava um código de consulta que "Minha reserva" aceita e que a tela exibe', async () => {
      mockCreateTransaction()
      db.tourPackage.findFirst.mockResolvedValue(PKG)
      mockCreatePixPayment.mockResolvedValue(PAYMENT_RESULT)
      db.booking.update.mockResolvedValue(BOOKING_WITH_PAYMENT)

      await app.inject({
        method: 'POST',
        url: `/tenants/${TENANT.slug}/bookings`,
        payload: VALID_BODY,
      })

      const { id, code } = lastBookingCreate.mock.calls[0][0].data
      // O web mostra ao turista os 6 últimos caracteres do id (ConfirmationCard, MinhaReservaClient)
      expect(code).toBe(id.slice(-6))
      // ...e a consulta (POST /bookings/lookup) só aceita o que este schema valida
      expect(
        selfServiceBodySchema.safeParse({ email: VALID_BODY.customerEmail, code }).success,
      ).toBe(true)
    })
  })

  describe('link de cancelamento', () => {
    it('token de cancelamento vence no início do passeio', async () => {
      mockCreateTransaction()
      db.tourPackage.findFirst.mockResolvedValue(PKG)
      mockCreatePixPayment.mockResolvedValue(PAYMENT_RESULT)
      db.booking.update.mockResolvedValue(BOOKING_WITH_PAYMENT)

      await app.inject({
        method: 'POST',
        url: `/tenants/${TENANT.slug}/bookings`,
        payload: VALID_BODY,
      })

      const createData = lastBookingCreate.mock.calls[0][0].data
      expect(createData.cancelTokenExpiresAt).toEqual(OPEN_SLOT.startsAt)
    })
  })

  describe('preço por grupo', () => {
    async function postWith(slot: Record<string, unknown>, body: Record<string, unknown>) {
      const slotUpdate = vi.fn().mockResolvedValue({})
      const bookingCreate = vi.fn().mockResolvedValue(BOOKING_PENDING)
      db.$transaction.mockImplementation(async (fn: Function) =>
        fn({
          $queryRaw: vi.fn().mockResolvedValue([{ ...OPEN_SLOT, ...slot }]),
          departureSlot: { update: slotUpdate },
          booking: { create: bookingCreate },
        }),
      )
      db.tourPackage.findFirst.mockResolvedValue(PKG)
      mockCreatePixPayment.mockResolvedValue(PAYMENT_RESULT)
      db.booking.update.mockResolvedValue(BOOKING_WITH_PAYMENT)
      const res = await app.inject({
        method: 'POST',
        url: `/tenants/${TENANT.slug}/bookings`,
        payload: { ...VALID_BODY, ...body },
      })
      return { res, slotUpdate, bookingCreate }
    }

    it('4 pessoas: cobra o preço do grupo, 1 guia, ocupa o horário inteiro', async () => {
      const { res, slotUpdate, bookingCreate } = await postWith({ price: '600.00' }, { pax: 4 })

      expect(res.statusCode).toBe(201)
      expect(mockCreatePixPayment).toHaveBeenCalledWith(
        expect.objectContaining({ transactionAmount: 600 }),
      )
      expect(bookingCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({ guides: 1, amount: 600, isPrivate: false, pax: 4 }),
      })
      expect(slotUpdate).toHaveBeenCalledWith({
        where: { id: SLOT_ID },
        data: { booked: 4, status: 'FULL' },
      })
    })

    it('12 pessoas, 2 guias: preço do grupo + guia extra', async () => {
      const { res, bookingCreate } = await postWith(
        { price: '600.00', maxGuides: 2, extraGuidePrice: '400.00' },
        { pax: 12 },
      )

      expect(res.statusCode).toBe(201)
      expect(mockCreatePixPayment).toHaveBeenCalledWith(
        expect.objectContaining({ transactionAmount: 1000 }),
      )
      expect(bookingCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({ guides: 2, amount: 1000 }),
      })
    })

    it('isPrivate: true é gravado', async () => {
      const { res, bookingCreate } = await postWith({}, { pax: 2, isPrivate: true })

      expect(res.statusCode).toBe(201)
      expect(bookingCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({ isPrivate: true }),
      })
    })

    it('resposta inclui guides, isPrivate e amount (número)', async () => {
      db.$transaction.mockImplementation(async (fn: Function) =>
        fn({
          $queryRaw: vi.fn().mockResolvedValue([OPEN_SLOT]),
          departureSlot: { update: vi.fn() },
          booking: { create: vi.fn().mockResolvedValue(BOOKING_PENDING) },
        }),
      )
      db.tourPackage.findFirst.mockResolvedValue(PKG)
      mockCreatePixPayment.mockResolvedValue(PAYMENT_RESULT)
      db.booking.update.mockResolvedValue({
        ...BOOKING_WITH_PAYMENT,
        guides: 2,
        isPrivate: true,
        amount: '1000.00',
      })

      const res = await app.inject({
        method: 'POST',
        url: `/tenants/${TENANT.slug}/bookings`,
        payload: VALID_BODY,
      })

      expect(res.json()).toMatchObject({ guides: 2, isPrivate: true, amount: 1000 })
    })
  })

  describe('userId opcional (JWT)', () => {
    async function post(headers: Record<string, string>) {
      mockCreateTransaction()
      db.tourPackage.findFirst.mockResolvedValue(PKG)
      mockCreatePixPayment.mockResolvedValue(PAYMENT_RESULT)
      db.booking.update.mockResolvedValue(BOOKING_WITH_PAYMENT)
      return app.inject({
        method: 'POST',
        url: `/tenants/${TENANT.slug}/bookings`,
        headers,
        payload: VALID_BODY,
      })
    }

    it('grava userId quando o token é de CLIENTE', async () => {
      const token = app.jwt.sign({ sub: 'c1', role: 'CLIENTE', tenantId: TENANT.id, name: 'Cli' })
      const res = await post({ authorization: `Bearer ${token}` })
      expect(res.statusCode).toBe(201)
      expect(lastBookingCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({ userId: 'c1' }),
      })
    })

    it('não grava userId para CONDUTOR', async () => {
      const token = app.jwt.sign({ sub: 'g1', role: 'CONDUTOR', tenantId: TENANT.id, name: 'Guia' })
      const res = await post({ authorization: `Bearer ${token}` })
      expect(res.statusCode).toBe(201)
      expect(lastBookingCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({ userId: null }),
      })
    })

    it('token inválido segue como guest (201, userId nulo)', async () => {
      const res = await post({ authorization: 'Bearer lixo' })
      expect(res.statusCode).toBe(201)
      expect(lastBookingCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({ userId: null }),
      })
    })

    it('falha na notificação não altera a resposta (201)', async () => {
      ;(notifyBookingEvent as Mock).mockRejectedValueOnce(new Error('db'))
      const res = await post({})
      expect(res.statusCode).toBe(201)
      expect(notifyBookingEvent).toHaveBeenCalledWith(
        expect.anything(),
        BOOKING_PENDING.id,
        'created',
      )
    })
  })

  describe('idempotência', () => {
    it('retorna 200 com booking existente quando Idempotency-Key já foi usada', async () => {
      db.booking.findUnique.mockResolvedValue({
        ...BOOKING_WITH_PAYMENT,
        idempotencyKey: 'chave-unica-123',
      })

      const res = await app.inject({
        method: 'POST',
        url: `/tenants/${TENANT.slug}/bookings`,
        headers: { 'Idempotency-Key': 'chave-unica-123' },
        payload: VALID_BODY,
      })

      expect(res.statusCode).toBe(200)
      expect(res.json().id).toBe(BOOKING_WITH_PAYMENT.id)
      expect(mockCreatePixPayment).not.toHaveBeenCalled()
    })

    it('mesma Idempotency-Key com outra reserva (outro slot/pax/e-mail) → 409, não a reserva antiga', async () => {
      db.booking.findUnique.mockResolvedValue({ ...BOOKING_WITH_PAYMENT, idempotencyKey: 'k1' })

      const res = await app.inject({
        method: 'POST',
        url: `/tenants/${TENANT.slug}/bookings`,
        headers: { 'Idempotency-Key': 'k1' },
        payload: { ...VALID_BODY, pax: 3 },
      })

      expect(res.statusCode).toBe(409)
      expect(mockCreatePixPayment).not.toHaveBeenCalled()
    })
  })

  describe('erros de validação', () => {
    it('retorna 404 quando tenant não existe', async () => {
      db.tenant.findUnique.mockResolvedValue(null)

      const res = await app.inject({
        method: 'POST',
        url: '/tenants/inexistente/bookings',
        payload: VALID_BODY,
      })

      expect(res.statusCode).toBe(404)
    })

    it('retorna 404 quando slot não existe', async () => {
      db.$transaction.mockImplementation(async (fn: Function) => {
        const tx = {
          $queryRaw: vi.fn().mockResolvedValue([]), // slot não encontrado
          departureSlot: { update: vi.fn() },
          booking: { create: vi.fn() },
        }
        return fn(tx)
      })

      const res = await app.inject({
        method: 'POST',
        url: `/tenants/${TENANT.slug}/bookings`,
        payload: VALID_BODY,
      })

      expect(res.statusCode).toBe(404)
    })

    it('retorna 400 quando slot não está OPEN', async () => {
      db.$transaction.mockImplementation(async (fn: Function) => {
        const tx = {
          $queryRaw: vi.fn().mockResolvedValue([{ ...OPEN_SLOT, status: 'FULL' }]),
          departureSlot: { update: vi.fn() },
          booking: { create: vi.fn() },
        }
        return fn(tx)
      })

      const res = await app.inject({
        method: 'POST',
        url: `/tenants/${TENANT.slug}/bookings`,
        payload: VALID_BODY,
      })

      expect(res.statusCode).toBe(400)
    })

    it.each([
      ['rascunho', { publishedAt: null }],
      ['arquivado', { active: false }],
      ['de destino arquivado', { destinationActive: false }],
    ])('retorna 400 sem reservar quando o roteiro está %s', async (_label, pkgState) => {
      const slotUpdate = vi.fn()
      const bookingCreate = vi.fn()
      db.$transaction.mockImplementation(async (fn: Function) => {
        const tx = {
          $queryRaw: vi.fn().mockResolvedValue([{ ...OPEN_SLOT, ...pkgState }]),
          departureSlot: { update: slotUpdate },
          booking: { create: bookingCreate },
        }
        return fn(tx)
      })

      const res = await app.inject({
        method: 'POST',
        url: `/tenants/${TENANT.slug}/bookings`,
        payload: VALID_BODY,
      })

      expect(res.statusCode).toBe(400)
      expect(res.json().message).toBe('Slot indisponível')
      expect(slotUpdate).not.toHaveBeenCalled()
      expect(bookingCreate).not.toHaveBeenCalled()
      expect(mockCreatePixPayment).not.toHaveBeenCalled()
    })

    it('retorna 400 "Slot indisponível" quando o horário já tem reserva (booked > 0, legado)', async () => {
      const slotUpdate = vi.fn()
      const bookingCreate = vi.fn()
      db.$transaction.mockImplementation(async (fn: Function) => {
        const tx = {
          $queryRaw: vi.fn().mockResolvedValue([{ ...OPEN_SLOT, booked: 3 }]),
          departureSlot: { update: slotUpdate },
          booking: { create: bookingCreate },
        }
        return fn(tx)
      })

      const res = await app.inject({
        method: 'POST',
        url: `/tenants/${TENANT.slug}/bookings`,
        payload: VALID_BODY,
      })

      expect(res.statusCode).toBe(400)
      expect(res.json().message).toBe('Slot indisponível')
      expect(slotUpdate).not.toHaveBeenCalled()
      expect(bookingCreate).not.toHaveBeenCalled()
    })

    it('retorna 400 (grupo grande demais) com mais de 8 pessoas e sem guia extra no roteiro', async () => {
      const bookingCreate = vi.fn()
      db.$transaction.mockImplementation(async (fn: Function) =>
        fn({
          $queryRaw: vi.fn().mockResolvedValue([{ ...OPEN_SLOT, maxGuides: 2 }]),
          departureSlot: { update: vi.fn() },
          booking: { create: bookingCreate },
        }),
      )

      const res = await app.inject({
        method: 'POST',
        url: `/tenants/${TENANT.slug}/bookings`,
        payload: { ...VALID_BODY, pax: 9 },
      })

      expect(res.statusCode).toBe(400)
      expect(res.json().message).toBe('Este roteiro atende grupos de até 8 pessoas')
      expect(bookingCreate).not.toHaveBeenCalled()
    })

    it('retorna 400 (guias insuficientes) quando o horário tem menos guias que o necessário', async () => {
      const bookingCreate = vi.fn()
      db.$transaction.mockImplementation(async (fn: Function) =>
        fn({
          $queryRaw: vi
            .fn()
            .mockResolvedValue([{ ...OPEN_SLOT, maxGuides: 2, extraGuidePrice: '400.00' }]),
          departureSlot: { update: vi.fn() },
          booking: { create: bookingCreate },
        }),
      )

      const res = await app.inject({
        method: 'POST',
        url: `/tenants/${TENANT.slug}/bookings`,
        payload: { ...VALID_BODY, pax: 17 }, // 3 guias > maxGuides 2
      })

      expect(res.statusCode).toBe(400)
      expect(res.json().message).toBe('Este horário não tem guias suficientes para 17 pessoas')
      expect(bookingCreate).not.toHaveBeenCalled()
      expect(mockCreatePixPayment).not.toHaveBeenCalled()
    })

    it('retorna 400 quando faltam menos de 24h para o início (corte de reserva)', async () => {
      const update = vi.fn()
      db.$transaction.mockImplementation(async (fn: Function) => {
        const tx = {
          $queryRaw: vi
            .fn()
            .mockResolvedValue([{ ...OPEN_SLOT, startsAt: new Date(Date.now() + 12 * 3600_000) }]),
          departureSlot: { update },
          booking: { create: vi.fn() },
        }
        return fn(tx)
      })

      const res = await app.inject({
        method: 'POST',
        url: `/tenants/${TENANT.slug}/bookings`,
        payload: VALID_BODY,
      })

      expect(res.statusCode).toBe(400)
      expect(res.json().message).toMatch(/24h/)
      expect(update).not.toHaveBeenCalled()
    })
  })

  describe('falha no pagamento + compensação', () => {
    it('libera a reserva e as vagas quando createPixPayment falha', async () => {
      const releaseBookingUpdate = vi.fn().mockResolvedValue({ count: 1 })
      const releaseSlotUpdate = vi.fn().mockResolvedValue({ count: 1 })

      db.$transaction
        .mockImplementationOnce(async (fn: Function) => {
          // Tx1: lock slot + increment booked + persist booking
          const tx = {
            $queryRaw: vi.fn().mockResolvedValue([OPEN_SLOT]),
            departureSlot: { update: vi.fn().mockResolvedValue({}) },
            booking: { create: vi.fn().mockResolvedValue(BOOKING_PENDING) },
          }
          return fn(tx)
        })
        .mockImplementationOnce(async (fn: Function) => {
          const tx = {
            booking: { updateMany: releaseBookingUpdate },
            departureSlot: {
              findUnique: vi.fn().mockResolvedValue({ status: 'OPEN' }),
              updateMany: releaseSlotUpdate,
            },
          }
          return fn(tx)
        })

      db.tourPackage.findFirst.mockResolvedValue(PKG)
      mockCreatePixPayment.mockRejectedValue(new Error('Mercado Pago offline'))

      const res = await app.inject({
        method: 'POST',
        url: `/tenants/${TENANT.slug}/bookings`,
        payload: VALID_BODY,
      })

      expect(res.statusCode).toBeGreaterThanOrEqual(500)
      // A reserva vira EXPIRED (só se ainda estiver PENDING) e as vagas voltam
      expect(releaseBookingUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: expect.any(String), status: 'PENDING' } }),
      )
      expect(releaseSlotUpdate).toHaveBeenCalled()
    })
  })

  // -------------------------------------------------------------------------
  // C-2 / C-3 / A-4 — garantias do fluxo de criação
  // -------------------------------------------------------------------------
  describe('C-2: a reserva é persistida junto com a reserva de vagas', () => {
    it('cria o Booking na MESMA transação que incrementa o slot, antes de chamar o MP', async () => {
      const slotUpdate = vi.fn().mockResolvedValue({})
      const bookingCreate = vi.fn().mockResolvedValue(BOOKING_PENDING)

      db.$transaction.mockImplementation(async (fn: Function) =>
        fn({
          $queryRaw: vi.fn().mockResolvedValue([OPEN_SLOT]),
          departureSlot: { update: slotUpdate },
          booking: { create: bookingCreate },
        }),
      )
      db.tourPackage.findFirst.mockResolvedValue(PKG)
      mockCreatePixPayment.mockResolvedValue(PAYMENT_RESULT)
      db.booking.update.mockResolvedValue(BOOKING_WITH_PAYMENT)

      await app.inject({
        method: 'POST',
        url: `/tenants/${TENANT.slug}/bookings`,
        payload: VALID_BODY,
      })

      // Ambos dentro da transação: vaga nunca fica presa sem uma linha que a libere
      expect(slotUpdate).toHaveBeenCalled()
      expect(bookingCreate).toHaveBeenCalled()
      // E o Booking já existe quando o MP é chamado
      expect(bookingCreate.mock.invocationCallOrder[0]).toBeLessThan(
        mockCreatePixPayment.mock.invocationCallOrder[0],
      )
    })

    it('A-4: expiresAt respeita BOOKING_EXPIRY_MINUTES em vez das 24h do MP', async () => {
      process.env.BOOKING_EXPIRY_MINUTES = '45'
      const bookingCreate = vi.fn().mockResolvedValue(BOOKING_PENDING)

      db.$transaction.mockImplementation(async (fn: Function) =>
        fn({
          $queryRaw: vi.fn().mockResolvedValue([OPEN_SLOT]),
          departureSlot: { update: vi.fn().mockResolvedValue({}) },
          booking: { create: bookingCreate },
        }),
      )
      db.tourPackage.findFirst.mockResolvedValue(PKG)
      const pixExpiresAt = new Date(Date.now() + 45 * 60_000)
      mockCreatePixPayment.mockResolvedValue({ ...PAYMENT_RESULT, expiresAt: pixExpiresAt })
      db.booking.update.mockResolvedValue(BOOKING_WITH_PAYMENT)

      const before = Date.now()
      await app.inject({
        method: 'POST',
        url: `/tenants/${TENANT.slug}/bookings`,
        payload: VALID_BODY,
      })

      const written = bookingCreate.mock.calls[0][0].data.expiresAt as Date
      const minutesAhead = (written.getTime() - before) / 60_000
      expect(minutesAhead).toBeGreaterThan(44)
      expect(minutesAhead).toBeLessThan(46)

      // O MP recebe a duração e conta a partir de quando cria a cobrança (sem expiresAt calculado antes)
      const pixInput = mockCreatePixPayment.mock.calls[0][0]
      expect(pixInput.expiresInMinutes).toBe(45)
      expect(pixInput).not.toHaveProperty('expiresAt')

      // E o vencimento real do PIX devolvido pelo MP é gravado na reserva
      expect(db.booking.update.mock.calls[0][0].data.expiresAt).toBe(pixExpiresAt)
    })

    it('PIX nunca é pedido abaixo do mínimo do MP: BOOKING_EXPIRY_MINUTES=30 vira 31', async () => {
      process.env.BOOKING_EXPIRY_MINUTES = '30'

      db.$transaction.mockImplementation(async (fn: Function) =>
        fn({
          $queryRaw: vi.fn().mockResolvedValue([OPEN_SLOT]),
          departureSlot: { update: vi.fn().mockResolvedValue({}) },
          booking: { create: vi.fn().mockResolvedValue(BOOKING_PENDING) },
        }),
      )
      db.tourPackage.findFirst.mockResolvedValue(PKG)
      mockCreatePixPayment.mockResolvedValue(PAYMENT_RESULT)
      db.booking.update.mockResolvedValue(BOOKING_WITH_PAYMENT)

      await app.inject({
        method: 'POST',
        url: `/tenants/${TENANT.slug}/bookings`,
        payload: VALID_BODY,
      })

      expect(mockCreatePixPayment.mock.calls[0][0].expiresInMinutes).toBe(31)
    })
  })

  describe('C-3: corrida de Idempotency-Key', () => {
    it('devolve a reserva vencedora sem criar uma segunda cobrança PIX', async () => {
      const winner = { ...BOOKING_WITH_PAYMENT, idempotencyKey: 'chave-concorrente' }

      // Fast path não encontra nada (as duas requisições chegaram juntas)...
      db.booking.findUnique.mockResolvedValueOnce(null)
      // ...a transação perde a corrida na constraint única...
      const p2002 = new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
      })
      db.$transaction.mockRejectedValue(p2002)
      // ...e a releitura encontra a reserva da vencedora
      db.booking.findUnique.mockResolvedValueOnce(winner)

      const res = await app.inject({
        method: 'POST',
        url: `/tenants/${TENANT.slug}/bookings`,
        headers: { 'Idempotency-Key': 'chave-concorrente' },
        payload: VALID_BODY,
      })

      expect(res.statusCode).toBe(200)
      expect(res.json().id).toBe(winner.id)
      // O ponto do C-3: nenhuma segunda cobrança é criada
      expect(mockCreatePixPayment).not.toHaveBeenCalled()
    })
  })

  describe('colisão do código de 6 caracteres', () => {
    it('gera outro id e tenta de novo em vez de responder 500', async () => {
      const codeCollision = new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
        meta: { target: ['tenantId', 'code'] },
      })
      const bookingCreate = vi.fn().mockResolvedValue(BOOKING_PENDING)
      db.$transaction
        .mockRejectedValueOnce(codeCollision)
        .mockImplementation(async (fn: Function) =>
          fn({
            $queryRaw: vi.fn().mockResolvedValue([OPEN_SLOT]),
            departureSlot: { update: vi.fn() },
            booking: { create: bookingCreate },
          }),
        )
      db.tourPackage.findFirst.mockResolvedValue(PKG)
      mockCreatePixPayment.mockResolvedValue(PAYMENT_RESULT)
      db.booking.update.mockResolvedValue(BOOKING_WITH_PAYMENT)

      const res = await app.inject({
        method: 'POST',
        url: `/tenants/${TENANT.slug}/bookings`,
        payload: VALID_BODY,
      })

      expect(res.statusCode).toBe(201)
      expect(db.$transaction).toHaveBeenCalledTimes(2)
    })
  })
})

describe('PIX fixo (PAYMENT_MODE=pix_fixo)', () => {
  const original = { mode: process.env.PAYMENT_MODE, expiry: process.env.BOOKING_EXPIRY_MINUTES }
  afterEach(() => {
    if (original.mode === undefined) delete process.env.PAYMENT_MODE
    else process.env.PAYMENT_MODE = original.mode
    if (original.expiry === undefined) delete process.env.BOOKING_EXPIRY_MINUTES
    else process.env.BOOKING_EXPIRY_MINUTES = original.expiry
  })

  it('segura a vaga 12h, grava sem cobrança do MP e avisa o super-admin', async () => {
    process.env.PAYMENT_MODE = 'pix_fixo'
    delete process.env.BOOKING_EXPIRY_MINUTES
    mockCreateTransaction()
    db.tourPackage.findFirst.mockResolvedValue(PKG)
    const expiresAt = new Date(Date.now() + 720 * 60_000)
    mockCreatePixPayment.mockResolvedValue({
      paymentId: null,
      paymentUrl: null,
      qrCode: '000201-pix-fixo',
      expiresAt,
    })
    db.booking.update.mockResolvedValue({
      ...BOOKING_WITH_PAYMENT,
      paymentId: null,
      paymentUrl: null,
      qrCode: '000201-pix-fixo',
      expiresAt,
    })

    const res = await app.inject({
      method: 'POST',
      url: `/tenants/${TENANT.slug}/bookings`,
      payload: VALID_BODY,
    })

    expect(res.statusCode).toBe(201)
    expect(mockCreatePixPayment.mock.calls[0][0].expiresInMinutes).toBe(720)
    expect(db.booking.update.mock.calls[0][0].data).toMatchObject({
      paymentId: null,
      paymentUrl: null,
      qrCode: '000201-pix-fixo',
    })
    expect(res.json()).toMatchObject({ qrCode: '000201-pix-fixo', paymentId: null })
    expect(notifyPixFixoPending).toHaveBeenCalledWith(expect.anything(), BOOKING_PENDING.id)
  })

  it('reserva do Mercado Pago não avisa o super-admin', async () => {
    mockCreateTransaction()
    db.tourPackage.findFirst.mockResolvedValue(PKG)
    mockCreatePixPayment.mockResolvedValue(PAYMENT_RESULT)
    db.booking.update.mockResolvedValue(BOOKING_WITH_PAYMENT)

    const res = await app.inject({
      method: 'POST',
      url: `/tenants/${TENANT.slug}/bookings`,
      payload: VALID_BODY,
    })

    expect(res.statusCode).toBe(201)
    expect(notifyPixFixoPending).not.toHaveBeenCalled()
  })
})

describe('pré-lançamento (LANCAMENTO no futuro)', () => {
  const original = process.env.LANCAMENTO
  afterEach(() => {
    if (original === undefined) delete process.env.LANCAMENTO
    else process.env.LANCAMENTO = original
  })

  it('POST /tenants/:slug/bookings responde 503 sem tocar Prisma nem Mercado Pago', async () => {
    process.env.LANCAMENTO = new Date(Date.now() + 86_400_000).toISOString()

    const res = await app.inject({
      method: 'POST',
      url: `/tenants/${TENANT.slug}/bookings`,
      payload: VALID_BODY,
    })

    expect(res.statusCode).toBe(503)
    expect(res.json()).toEqual({ message: 'Reservas em breve' })
    expect(db.tenant.findUnique).not.toHaveBeenCalled()
    expect(db.$transaction).not.toHaveBeenCalled()
    expect(mockCreatePixPayment).not.toHaveBeenCalled()
  })

  it('POST /tenants/:slug/bookings não responde 503 com LANCAMENTO no passado', async () => {
    process.env.LANCAMENTO = new Date(Date.now() - 86_400_000).toISOString()

    const res = await app.inject({
      method: 'POST',
      url: `/tenants/${TENANT.slug}/bookings`,
      payload: VALID_BODY,
    })

    expect(res.statusCode).not.toBe(503)
  })
})
