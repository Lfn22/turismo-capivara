import { describe, it, expect, afterEach, vi } from 'vitest'
import { webUrl } from './web-url'

describe('webUrl', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('usa WEB_URL sem a barra final', () => {
    vi.stubEnv('WEB_URL', 'https://site.example/')
    vi.stubEnv('APP_URL', 'https://outro.example')
    expect(webUrl()).toBe('https://site.example')
  })

  it('cai para APP_URL quando WEB_URL não existe', () => {
    vi.stubEnv('WEB_URL', undefined as unknown as string)
    vi.stubEnv('APP_URL', 'https://app.example')
    expect(webUrl()).toBe('https://app.example')
  })
})
