import { describe, expect, it } from 'vitest'
import { uniqueViolationFields } from './unique-violation'

describe('uniqueViolationFields', () => {
  it('lê os campos do driver adapter (Prisma 7 + adapter-pg)', () => {
    const err = {
      code: 'P2002',
      meta: {
        driverAdapterError: {
          cause: {
            kind: 'UniqueConstraintViolation',
            constraint: { fields: ['"tenantId"', 'code'] },
          },
        },
      },
    }
    expect(uniqueViolationFields(err)).toEqual(['tenantId', 'code'])
  })

  it('mantém compatibilidade com meta.target', () => {
    expect(uniqueViolationFields({ code: 'P2002', meta: { target: ['email'] } })).toEqual(['email'])
  })

  it('sem informação de campos → lista vazia', () => {
    expect(uniqueViolationFields({ code: 'P2002' })).toEqual([])
    expect(uniqueViolationFields(null)).toEqual([])
  })
})
