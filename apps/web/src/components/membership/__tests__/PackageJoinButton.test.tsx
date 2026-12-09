import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('next-auth/react', () => ({
  useSession: () => ({ status: 'authenticated', data: { user: { role: 'CONDUTOR' } } }),
}))

const norm = (s: string | null) => (s ?? '').replace(/\u00a0/g, ' ')

function mockFetch(memberships: unknown, membership?: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const path = decodeURIComponent(String(url))
      const body = path.endsWith('/membership') ? membership : memberships
      return { ok: true, status: 200, json: async () => body }
    }),
  )
}

describe('PackageJoinButton preço', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  it('mostra Valor para guia aprovado com prices', async () => {
    mockFetch({
      approved: true,
      conductorPackageIds: [],
      packages: [],
      prices: { 'pkg-1': { price: 150, extraGuidePrice: null } },
    })
    const { default: Btn } = await import('../PackageJoinButton')
    const { container } = render(<Btn packageId="pkg-1" />)
    await screen.findByText('Quero atuar neste roteiro')
    expect(norm(container.textContent)).toContain('Valor: R$ 150,00')
    expect(norm(container.textContent)).not.toContain('guia extra')
  })

  it('inclui guia extra quando extraGuidePrice não é null', async () => {
    mockFetch({
      approved: true,
      conductorPackageIds: [],
      packages: [],
      prices: { 'pkg-1': { price: 150, extraGuidePrice: 40 } },
    })
    const { default: Btn } = await import('../PackageJoinButton')
    const { container } = render(<Btn packageId="pkg-1" />)
    await screen.findByText('Quero atuar neste roteiro')
    expect(norm(container.textContent)).toContain('Valor: R$ 150,00 + R$ 40,00 por guia extra')
  })

  it('sem prices não mostra R$', async () => {
    mockFetch({ approved: false, conductorPackageIds: [], packages: [] })
    const { default: Btn } = await import('../PackageJoinButton')
    const { container } = render(<Btn packageId="pkg-1" />)
    await screen.findByText('Disponível após verificação')
    expect(container.textContent).not.toContain('R$')
  })
})

describe('PackageMembershipButton preço', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  it('mostra Valor para guia aprovado', async () => {
    mockFetch(
      {
        approved: true,
        conductorPackageIds: [],
        packages: [],
        prices: { 'pkg-1': { price: 150, extraGuidePrice: 40 } },
      },
      { state: 'OUT', ownerName: null, rejectionReason: null, bookings: [] },
    )
    const { default: Btn } = await import('../PackageMembershipButton')
    const { container } = render(<Btn packageId="pkg-1" />)
    await screen.findByText('Quero atuar neste roteiro')
    await screen.findByText(/Valor:/)
    expect(norm(container.textContent)).toContain('Valor: R$ 150,00 + R$ 40,00 por guia extra')
  })

  it('sem prices não mostra R$', async () => {
    mockFetch(
      { approved: false, conductorPackageIds: [], packages: [] },
      { state: 'UNVERIFIED', ownerName: null, rejectionReason: null, bookings: [] },
    )
    const { default: Btn } = await import('../PackageMembershipButton')
    const { container } = render(<Btn packageId="pkg-1" />)
    await screen.findByText('Disponível após verificação')
    expect(container.textContent).not.toContain('R$')
  })
})
