import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

import GuidesSection from './GuidesSection'

afterEach(() => cleanup())

describe('GuidesSection', () => {
  it('"Ver todos os guias" leva a /guias e o card leva ao perfil do guia', () => {
    render(
      <GuidesSection guides={[{ id: 'gp1', name: 'Ana Guia', photoUrl: null, specialties: [] }]} />,
    )
    expect(screen.getByRole('link', { name: /Ver todos os guias/ })).toHaveAttribute(
      'href',
      '/guias',
    )
    expect(screen.getByRole('link', { name: /Ana Guia/ })).toHaveAttribute('href', '/guias/gp1')
  })
})
