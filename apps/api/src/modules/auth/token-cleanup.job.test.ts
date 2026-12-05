import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { FastifyInstance } from 'fastify'

vi.mock('../../database', () => ({
  default: {
    refreshToken: { deleteMany: vi.fn() },
  },
}))

vi.mock('../../shared/sentry', () => ({
  Sentry: { captureException: vi.fn() },
}))

import prisma from '../../database'
import { Sentry } from '../../shared/sentry'
import { createTokenCleanupJob } from './token.service'

function makeApp() {
  return { log: { info: vi.fn(), error: vi.fn() } } as unknown as FastifyInstance & {
    log: { info: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> }
  }
}

describe('createTokenCleanupJob onTick', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('deleteMany rejeita: onTick não rejeita e reporta ao Sentry', async () => {
    const err = new Error('db down')
    vi.mocked(prisma.refreshToken.deleteMany).mockRejectedValue(err)
    const app = makeApp()

    const job = createTokenCleanupJob(app)
    await expect(job.onTick()).resolves.toBeUndefined()

    expect(Sentry.captureException).toHaveBeenCalledWith(err, {
      tags: { job: 'token-cleanup' },
    })
    expect(app.log.error).toHaveBeenCalledWith(
      { err },
      '[cron:token-cleanup] Failed to clean up refresh tokens',
    )
  })

  it('sucesso: Sentry não é chamado', async () => {
    vi.mocked(prisma.refreshToken.deleteMany).mockResolvedValue({ count: 3 })
    const app = makeApp()

    const job = createTokenCleanupJob(app)
    await job.onTick()

    expect(Sentry.captureException).not.toHaveBeenCalled()
    expect(app.log.error).not.toHaveBeenCalled()
  })
})
