import { afterEach, describe, expect, it } from 'vitest'
import { isEmBreve } from './em-breve'

describe('isEmBreve', () => {
  const original = process.env.EM_BREVE

  afterEach(() => {
    if (original === undefined) delete process.env.EM_BREVE
    else process.env.EM_BREVE = original
  })

  it('é false sem a variável', () => {
    delete process.env.EM_BREVE
    expect(isEmBreve()).toBe(false)
  })

  it('é false com "false"', () => {
    process.env.EM_BREVE = 'false'
    expect(isEmBreve()).toBe(false)
  })

  it('é false com "1"', () => {
    process.env.EM_BREVE = '1'
    expect(isEmBreve()).toBe(false)
  })

  it('é true com "true"', () => {
    process.env.EM_BREVE = 'true'
    expect(isEmBreve()).toBe(true)
  })
})
