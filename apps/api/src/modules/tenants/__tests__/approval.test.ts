/**
 * approval.test.ts
 * Integration tests for PATCH /tenants/:id/approve and PATCH /tenants/:id/reject
 * Uses Fastify inject + vi.mock for prisma and resend
 */
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest'
import type { Mock } from 'vitest'
import { buildApp } from '../../../__tests__/helpers/build-app'
import { tenantsRoutes } from '../tenants.routes'

// Mock Sentry before route import resolves
vi.mock('../../../shared/sentry', () => ({
  Sentry: {
    init: vi.fn(),
    captureException: vi.fn(),
    setTag: vi.fn(),
  },
  initSentry: vi.fn(),
}))

// ---------------------------------------------------------------------------
// Mock prisma
// ---------------------------------------------------------------------------
vi.mock('../../../database', () => ({
  default: {
    tenant: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    user: {
      create: vi.fn(),
      findUnique: vi.fn(),
    },
    auditLog: { create: vi.fn().mockResolvedValue({}) },
    $transaction: vi.fn(),
  },
}))

// Mock shared/email — control getResend() return value per test
const mockEmailSend = vi.fn().mockResolvedValue({ id: 'mock-email-id' })
vi.mock('../../../shared/email', () => ({
  getResend: vi.fn(() => ({ emails: { send: mockEmailSend } })),
  getEmailFrom: vi.fn(() => 'CAPI <noreply@capi.turismo>'),
}))

// Mock resend — no real emails in tests
vi.mock('resend', () => ({
  Resend: vi.fn().mockImplementation(() => ({
    emails: { send: vi.fn().mockResolvedValue({ id: 'mock-email-id' }) },
  })),
}))

// Mock bcryptjs
vi.mock('bcryptjs', () => ({
  hashSync: vi.fn().mockReturnValue('hashed-password'),
}))

import prisma from '../../../database'
import { Sentry } from '../../../shared/sentry'
const mockCaptureException = Sentry.captureException as ReturnType<typeof vi.fn>

const prismaMock = prisma as unknown as {
  $transaction: Mock
  tenant: { findMany: Mock; findUnique: Mock; create: Mock; update: Mock }
  user: { create: Mock; findUnique: Mock }
}

// ---------------------------------------------------------------------------
// App setup
// ---------------------------------------------------------------------------
const app = buildApp(tenantsRoutes)

let superAdminToken: string
let adminToken: string

beforeAll(async () => {
  await app.ready()
  superAdminToken = app.jwt.sign({
    sub: 'super-1',
    role: 'SUPER_ADMIN',
    tenantId: 'platform',
    name: 'Super Admin',
  })
  adminToken = app.jwt.sign({ sub: 'admin-1', role: 'ADMIN', tenantId: 'tenant-1', name: 'Admin' })
})

afterAll(async () => {
  await app.close()
})

beforeEach(() => {
  vi.clearAllMocks()
  // authenticate revalida tokens de equipe no banco
  prismaMock.user.findUnique.mockResolvedValue({ role: 'SUPER_ADMIN' })
})

const mockTenant = {
  id: 'tenant-abc',
  name: 'Capivara Tours',
  slug: 'capivara-tours',
  approvalStatus: 'PENDING',
  rejectionReason: null,
  createdAt: new Date(),
  users: [{ email: 'admin@capivara.com', name: 'Capivara Admin' }],
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe('Tenant approval', () => {
  it('PATCH /tenants/:id/approve by SUPER_ADMIN returns 200', async () => {
    prismaMock.tenant.findUnique.mockResolvedValue(mockTenant)
    prismaMock.tenant.update.mockResolvedValue({ ...mockTenant, approvalStatus: 'APPROVED' })

    const res = await app.inject({
      method: 'PATCH',
      url: '/tenants/tenant-abc/approve',
      headers: { Authorization: `Bearer ${superAdminToken}` },
    })

    expect(res.statusCode).toBe(200)
    expect(res.json<{ message: string }>().message).toBe('Agência aprovada com sucesso')
    expect(prismaMock.tenant.findUnique).toHaveBeenCalledTimes(1)
    expect(prismaMock.tenant.update).toHaveBeenCalledTimes(1)
  })

  it('PATCH /tenants/:id/approve by ADMIN (non-SUPER_ADMIN) returns 403', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: '/tenants/tenant-abc/approve',
      headers: { Authorization: `Bearer ${adminToken}` },
    })

    expect(res.statusCode).toBe(403)
  })

  it('PATCH /tenants/:id/reject by SUPER_ADMIN with reason returns 200', async () => {
    prismaMock.tenant.findUnique.mockResolvedValue(mockTenant)
    prismaMock.tenant.update.mockResolvedValue({
      ...mockTenant,
      approvalStatus: 'REJECTED',
      rejectionReason: 'Documentação inválida',
    })

    const res = await app.inject({
      method: 'PATCH',
      url: '/tenants/tenant-abc/reject',
      headers: { Authorization: `Bearer ${superAdminToken}` },
      payload: { reason: 'Documentação inválida' },
    })

    expect(res.statusCode).toBe(200)
    expect(res.json<{ message: string }>().message).toBe('Agência rejeitada')
    expect(prismaMock.tenant.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          approvalStatus: 'REJECTED',
          rejectionReason: 'Documentação inválida',
        }),
      }),
    )
  })

  it('PATCH /tenants/:id/approve on already-approved tenant returns 409', async () => {
    prismaMock.tenant.findUnique.mockResolvedValue({
      ...mockTenant,
      approvalStatus: 'APPROVED',
    })
    const res = await app.inject({
      method: 'PATCH',
      url: '/tenants/tenant-abc/approve',
      headers: { Authorization: `Bearer ${superAdminToken}` },
    })
    expect(res.statusCode).toBe(409)
  })

  it('PATCH /tenants/:id/reject on already-rejected tenant returns 409', async () => {
    prismaMock.tenant.findUnique.mockResolvedValue({
      ...mockTenant,
      approvalStatus: 'REJECTED',
    })
    const res = await app.inject({
      method: 'PATCH',
      url: '/tenants/tenant-abc/reject',
      headers: { Authorization: `Bearer ${superAdminToken}` },
      payload: { reason: 'Motivo qualquer' },
    })
    expect(res.statusCode).toBe(409)
  })
})

describe('Tenant approval — Sentry email capture (OPS-03)', () => {
  it('PATCH approve: captureException is called when email send fails', async () => {
    prismaMock.tenant.findUnique.mockResolvedValue(mockTenant)
    prismaMock.tenant.update.mockResolvedValue({ ...mockTenant, approvalStatus: 'APPROVED' })
    mockEmailSend.mockRejectedValueOnce(new Error('SMTP connection failed'))

    const res = await app.inject({
      method: 'PATCH',
      url: '/tenants/tenant-abc/approve',
      headers: { Authorization: `Bearer ${superAdminToken}` },
    })

    // DB state succeeds even when email fails
    expect(res.statusCode).toBe(200)
    expect(mockCaptureException).toHaveBeenCalledWith(expect.any(Error))
  })

  it('PATCH reject: captureException is called when email send fails', async () => {
    prismaMock.tenant.findUnique.mockResolvedValue(mockTenant)
    prismaMock.tenant.update.mockResolvedValue({
      ...mockTenant,
      approvalStatus: 'REJECTED',
      rejectionReason: 'Docs inválidos',
    })
    mockEmailSend.mockRejectedValueOnce(new Error('SMTP connection failed'))

    const res = await app.inject({
      method: 'PATCH',
      url: '/tenants/tenant-abc/reject',
      headers: { Authorization: `Bearer ${superAdminToken}` },
      payload: { reason: 'Docs inválidos' },
    })

    expect(res.statusCode).toBe(200)
    expect(mockCaptureException).toHaveBeenCalledWith(expect.any(Error))
  })
})
