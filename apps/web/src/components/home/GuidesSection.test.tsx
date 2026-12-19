import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

import GuidesSection from './GuidesSection'

afterEach(() => cleanup())

describe('GuidesSection', () => {
  it('"Ver todos os guias" leva a /guias e "Ver perfil" leva ao perfil do guia', () => {
    render(
      <GuidesSection guides={[{ id: 'gp1', name: 'Ana Guia', photoUrl: null, specialties: [] }]} />,
    )
    expect(screen.getByRole('link', { name: /Ver todos os guias/ })).toHaveAttribute(
      'href',
      '/guias',
    )
    expect(screen.getByRole('link', { name: 'Ver perfil' })).toHaveAttribute('href', '/guias/gp1')
  })

  it('mostra o nome em caixa de título, "Novo na CAPI" e no máximo 2 especialidades', () => {
    render(
      <GuidesSection
        guides={[
          {
            id: 'gp1',
            name: 'AUREMILIA DA COSTA',
            photoUrl: null,
            specialties: ['Trilhas', 'Cavernas', 'Arqueologia'],
          },
        ]}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Auremilia da Costa' })).toBeInTheDocument()
    expect(screen.getByText('Novo na CAPI')).toBeInTheDocument()
    expect(screen.getByText('Trilhas')).toBeInTheDocument()
    expect(screen.getByText('Cavernas')).toBeInTheDocument()
    expect(screen.queryByText('Arqueologia')).not.toBeInTheDocument()
  })

  it('fecha a grade com o card de captação que leva ao cadastro de guia', () => {
    render(
      <GuidesSection guides={[{ id: 'gp1', name: 'Ana Guia', photoUrl: null, specialties: [] }]} />,
    )
    expect(screen.getByRole('heading', { name: 'É guia na região?' })).toBeInTheDocument()
    expect(screen.getByText('Cadastre-se sem taxa e receba reservas com PIX.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Quero me cadastrar' })).toHaveAttribute(
      'href',
      '/cadastro/guia',
    )
  })
})
