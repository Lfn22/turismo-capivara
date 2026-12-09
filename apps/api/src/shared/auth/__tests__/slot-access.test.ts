import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../../database', () => ({
  default: {
    guideProfile: { findUnique: vi.fn() },
    packageGuide: { findFirst: vi.fn() },
  },
}))

import prisma from '../../../database'
import { slotAccess, slotScope, canTouchSlot } from '../slot-access'
import { canEditPackage } from '../edit-permissions'

const db = prisma as any
beforeEach(() => vi.clearAllMocks())

const u = (role: string, sub = 'user-1', tenantId = 'tenant-a') => ({ sub, role, tenantId })
const pkg = { id: 'pkg-1', tenantId: 'tenant-a', conductorId: 'owner-user' }

describe('slotAccess', () => {
  it('ADMIN do tenant dono gerencia todos os horários', async () => {
    expect(await slotAccess(u('ADMIN'), pkg)).toEqual({ kind: 'manager' })
  })

  it('ADMIN de outro tenant não tem acesso', async () => {
    expect(await slotAccess(u('ADMIN', 'x', 'tenant-b'), pkg)).toBeNull()
  })

  it('equipe da plataforma gerencia', async () => {
    expect(await slotAccess(u('SUPER_ADMIN', 'x', 'outro'), pkg)).toEqual({ kind: 'manager' })
  })

  it('CLIENTE não tem acesso', async () => {
    expect(await slotAccess(u('CLIENTE'), pkg)).toBeNull()
  })

  it('CONDUTOR dono é guia dono, sem checar participação', async () => {
    db.guideProfile.findUnique.mockResolvedValue({ id: 'gp-owner' })
    expect(await slotAccess(u('CONDUTOR', 'owner-user'), pkg)).toEqual({
      kind: 'guide',
      guideProfileId: 'gp-owner',
      owner: true,
    })
    expect(db.packageGuide.findFirst).not.toHaveBeenCalled()
  })

  it('CONDUTOR sem perfil de guia não tem acesso', async () => {
    db.guideProfile.findUnique.mockResolvedValue(null)
    expect(await slotAccess(u('CONDUTOR', 'owner-user'), pkg)).toBeNull()
  })

  it('CONDUTOR participante aceito (de outro tenant) é guia não dono', async () => {
    db.guideProfile.findUnique.mockResolvedValue({ id: 'gp-x' })
    db.packageGuide.findFirst.mockResolvedValue({ id: 'link-1' })
    expect(await slotAccess(u('CONDUTOR', 'guia-x', 'tenant-b'), pkg)).toEqual({
      kind: 'guide',
      guideProfileId: 'gp-x',
      owner: false,
    })
  })

  it('a consulta de participação exige aceite, guia aprovado e roteiro publicado, ativo, de tenant aprovado e destino não arquivado', async () => {
    db.guideProfile.findUnique.mockResolvedValue({ id: 'gp-x' })
    db.packageGuide.findFirst.mockResolvedValue({ id: 'link-1' })
    await slotAccess(u('CONDUTOR', 'guia-x', 'tenant-b'), pkg)
    const where = db.packageGuide.findFirst.mock.calls[0][0].where
    expect(where.packageId).toBe('pkg-1')
    expect(where.guideId).toBe('gp-x')
    expect(where.status).toBe('ACCEPTED')
    expect(where.guide).toEqual({ user: { approvalStatus: 'APPROVED' } })
    const conditions = JSON.stringify(where.package)
    expect(conditions).toContain('"active":true')
    expect(conditions).toContain('"publishedAt":{"not":null}')
    expect(conditions).toContain('"approvalStatus":"APPROVED"')
    expect(conditions).toContain('"destination":{"active":true}')
  })

  it('CONDUTOR sem participação válida (pendente, recusado, saiu, não aprovado ou roteiro fora do ar) não tem acesso', async () => {
    db.guideProfile.findUnique.mockResolvedValue({ id: 'gp-x' })
    db.packageGuide.findFirst.mockResolvedValue(null)
    expect(await slotAccess(u('CONDUTOR', 'guia-x'), pkg)).toBeNull()
  })

  it('participante continua sem poder editar o roteiro', () => {
    expect(canEditPackage(u('CONDUTOR', 'guia-x', 'tenant-b'), pkg)).toBe(false)
  })
})

describe('slotScope', () => {
  it('gestor vê todos os horários', () => {
    expect(slotScope({ kind: 'manager' })).toEqual({})
  })

  it('dono vê os seus e os legados sem guia', () => {
    expect(slotScope({ kind: 'guide', guideProfileId: 'gp-1', owner: true })).toEqual({
      OR: [{ guideId: 'gp-1' }, { guideId: null }],
    })
  })

  it('participante vê só os seus', () => {
    expect(slotScope({ kind: 'guide', guideProfileId: 'gp-1', owner: false })).toEqual({
      guideId: 'gp-1',
    })
  })
})

describe('canTouchSlot', () => {
  const owner = { kind: 'guide', guideProfileId: 'gp-1', owner: true } as const
  const participant = { kind: 'guide', guideProfileId: 'gp-2', owner: false } as const

  it('gestor toca qualquer horário', () => {
    expect(canTouchSlot({ kind: 'manager' }, { guideId: 'gp-9' })).toBe(true)
    expect(canTouchSlot({ kind: 'manager' }, { guideId: null })).toBe(true)
  })

  it('dono toca os seus e os sem guia, não os do participante', () => {
    expect(canTouchSlot(owner, { guideId: 'gp-1' })).toBe(true)
    expect(canTouchSlot(owner, { guideId: null })).toBe(true)
    expect(canTouchSlot(owner, { guideId: 'gp-2' })).toBe(false)
  })

  it('participante toca só os seus', () => {
    expect(canTouchSlot(participant, { guideId: 'gp-2' })).toBe(true)
    expect(canTouchSlot(participant, { guideId: null })).toBe(false)
    expect(canTouchSlot(participant, { guideId: 'gp-1' })).toBe(false)
  })
})
