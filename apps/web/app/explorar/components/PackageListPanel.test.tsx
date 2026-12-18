import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

vi.mock('@/src/components/membership/PackageJoinButton', () => ({ default: () => null }))

import PackageListPanel, { type SearchPackage } from './PackageListPanel'

afterEach(() => cleanup())

const PKG: SearchPackage = {
  id: 'p1',
  name: 'Trilha da Capivara',
  durationMinutes: 240,
  priceFrom: 33000,
  difficulty: 'EASY',
  tags: [],
  tenantSlug: 'capivara',
}

function renderPanel(packages: SearchPackage[]) {
  render(
    <PackageListPanel
      packages={packages}
      hoveredPackageId={null}
      selectedPackageId={null}
      onHover={() => {}}
      loading={false}
      hasMore={false}
      onLoadMore={() => {}}
    />,
  )
}

describe('PackageListPanel', () => {
  it('mostra "Sem vagas" no card do roteiro sem data aberta', () => {
    renderPanel([{ ...PKG, openSlotsCount: 0 }])
    expect(screen.getByText('Sem vagas')).toBeInTheDocument()
  })

  it('não mostra "Sem vagas" quando o roteiro tem data aberta', () => {
    renderPanel([{ ...PKG, openSlotsCount: 1 }])
    expect(screen.queryByText('Sem vagas')).not.toBeInTheDocument()
  })

  it('sem a contagem (antes do lançamento) não mostra "Sem vagas"', () => {
    renderPanel([PKG])
    expect(screen.queryByText('Sem vagas')).not.toBeInTheDocument()
  })
})
