import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../database', () => ({ default: { $executeRaw: vi.fn() } }))
vi.mock('../../shared/sentry', () => ({ Sentry: { captureException: vi.fn() } }))

import prisma from '../../database'
import { Sentry } from '../../shared/sentry'
import { completeFinishedBookings, createBookingCompletionJob } from './completion.job'

const db = prisma as any
const log = { info: vi.fn(), error: vi.fn() }
const app = { log } as any

beforeEach(() => vi.clearAllMocks())

describe('completeFinishedBookings', () => {
  it('conclui só reservas CONFIRMED/CHECKED_IN cujo passeio já terminou (saída + duração)', async () => {
    db.$executeRaw.mockResolvedValue(3)
    expect(await completeFinishedBookings()).toBe(3)
    const sql = (db.$executeRaw.mock.calls[0][0] as string[]).join('?')
    expect(sql).toContain(`SET "status" = 'COMPLETED'`)
    expect(sql).toContain(`"status" IN ('CONFIRMED', 'CHECKED_IN')`)
    expect(sql).toMatch(
      /"startsAt" \+ make_interval\(hours => GREATEST\(p\."duration", COALESCE\(p\."durationMaxHours", 0\)\)\) < \(now\(\) AT TIME ZONE 'UTC'\)/,
    )
  })
})

describe('createBookingCompletionJob', () => {
  it('erro no banco não derruba o processo: vai para o log e o Sentry', async () => {
    db.$executeRaw.mockRejectedValue(new Error('db fora'))
    await expect(createBookingCompletionJob(app).onTick()).resolves.toBeUndefined()
    expect(log.error).toHaveBeenCalled()
    expect(Sentry.captureException).toHaveBeenCalled()
  })
})
