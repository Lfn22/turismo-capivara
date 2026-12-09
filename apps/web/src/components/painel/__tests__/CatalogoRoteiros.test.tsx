import { describe, it, expect, vi, afterEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import CatalogoRoteiros from '../CatalogoRoteiros'

afterEach(() => vi.unstubAllGlobals())

type Item = {
  id: string
  name: string
  photo: string | null
  tenantSlug: string
  tenantName: string
  destinationSlug: string | null
  destinationTitle: string | null
  state: 'NONE' | 'PENDING' | 'REJECTED' | 'IN'
  price?: number
  extraGuidePrice?: number | null
}

const item = (over: Partial<Item>): Item => ({
  id: 'p1',
  name: 'Trilha do Y',
  photo: null,
  tenantSlug: 'agencia-y',
  tenantName: 'Agência Y',
  destinationSlug: 'serra',
  destinationTitle: 'Serra',
  state: 'NONE',
  ...over,
})

function stub(
  pages: Record<number, Item[]>,
  opts: { total?: number; approved?: boolean; postStatus?: number } = {},
) {
  const fetchMock = vi.fn(async (raw: string, init?: RequestInit) => {
    const url = decodeURIComponent(raw)
    if (init?.method === 'POST') {
      return new Response(JSON.stringify({ message: 'Erro do servidor' }), {
        status: opts.postStatus ?? 201,
      })
    }
    const page = Number(
      new URL(url.replace('/api/proxy?path=', 'http://x')).searchParams.get('page') ?? '1',
    )
    return new Response(
      JSON.stringify({
        approved: opts.approved ?? true,
        items: pages[page] ?? [],
        total: opts.total ?? (pages[page] ?? []).length,
        page,
        pageSize: 12,
        destinations: [
          { slug: 'serra', title: 'Serra' },
          { slug: 'mar', title: 'Mar' },
        ],
      }),
      { status: 200 },
    )
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const urls = (m: ReturnType<typeof stub>) =>
  m.mock.calls.map((c) => decodeURIComponent(c[0] as string))

describe('CatalogoRoteiros', () => {
  it('lista roteiros com agência, destino e o estado do pedido', async () => {
    stub({
      1: [
        item({ id: 'a', name: 'Roteiro A', state: 'NONE' }),
        item({ id: 'b', name: 'Roteiro B', state: 'PENDING' }),
        item({ id: 'c', name: 'Roteiro C', state: 'REJECTED' }),
        item({ id: 'd', name: 'Roteiro D', state: 'IN' }),
      ],
    })
    render(<CatalogoRoteiros />)

    expect(await screen.findByText('Roteiro A')).toBeInTheDocument()
    expect(screen.getAllByText('Agência Y · Serra')).toHaveLength(4)
    expect(
      screen.getByRole('button', { name: 'Pedir para participar de Roteiro A' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Pedido enviado · aguardando aprovação')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Pedir de novo para participar de Roteiro C' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Você já participa ✓')).toBeInTheDocument()
  })

  it('pedir para participar envia o pedido e mostra como enviado', async () => {
    const m = stub({ 1: [item({ id: 'a', name: 'Roteiro A' })] })
    render(<CatalogoRoteiros />)
    fireEvent.click(
      await screen.findByRole('button', { name: 'Pedir para participar de Roteiro A' }),
    )

    expect(await screen.findByText('Pedido enviado · aguardando aprovação')).toBeInTheDocument()
    const post = m.mock.calls.find((c) => (c[1] as RequestInit | undefined)?.method === 'POST')
    expect(decodeURIComponent(post![0] as string)).toContain('/packages/a/guides/me')
  })

  it('erro ao pedir mostra a mensagem da API', async () => {
    stub({ 1: [item({ id: 'a', name: 'Roteiro A' })] }, { postStatus: 422 })
    render(<CatalogoRoteiros />)
    fireEvent.click(
      await screen.findByRole('button', { name: 'Pedir para participar de Roteiro A' }),
    )
    expect(await screen.findByText('Erro do servidor')).toBeInTheDocument()
  })

  it('busca e destino refazem a consulta', async () => {
    const m = stub({ 1: [item({})] })
    render(<CatalogoRoteiros />)
    await screen.findByText('Trilha do Y')

    fireEvent.change(screen.getByLabelText('Buscar roteiro'), { target: { value: 'cachoeira' } })
    fireEvent.submit(screen.getByLabelText('Buscar roteiro').closest('form') as HTMLFormElement)
    await waitFor(() => expect(urls(m).some((u) => u.includes('q=cachoeira'))).toBe(true))

    fireEvent.change(screen.getByLabelText('Destino'), { target: { value: 'mar' } })
    await waitFor(() =>
      expect(urls(m).some((u) => u.includes('destination=mar') && u.includes('q=cachoeira'))).toBe(
        true,
      ),
    )
  })

  it('pagina com Próxima e Anterior', async () => {
    const m = stub(
      { 1: [item({ name: 'Primeira' })], 2: [item({ name: 'Segunda' })] },
      { total: 20 },
    )
    render(<CatalogoRoteiros />)
    await screen.findByText('Primeira')
    expect(screen.getByText('Página 1 de 2')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Próxima' }))
    expect(await screen.findByText('Segunda')).toBeInTheDocument()
    expect(urls(m).some((u) => u.includes('page=2'))).toBe(true)
    expect(screen.getByRole('button', { name: 'Próxima' })).toBeDisabled()
  })

  it('guia não aprovado vê os roteiros sem preço e sem poder pedir', async () => {
    stub({ 1: [item({ name: 'Roteiro A' })] }, { approved: false })
    render(<CatalogoRoteiros />)
    await screen.findByText('Roteiro A')
    expect(screen.getByText('Disponível após verificação')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Pedir/ })).toBeNull()
  })

  it('guia aprovado vê o valor com (i)', async () => {
    stub({ 1: [item({ name: 'Roteiro A', price: 600, extraGuidePrice: 150 })] })
    render(<CatalogoRoteiros />)
    expect(
      await screen.findByText(/Valor: R\$\s600,00 \+ R\$\s150,00 por guia extra/),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Mais informações sobre o valor do roteiro' }),
    ).toBeInTheDocument()
  })

  it('sem resultados mostra aviso', async () => {
    stub({ 1: [] })
    render(<CatalogoRoteiros />)
    expect(await screen.findByText('Nenhum roteiro encontrado')).toBeInTheDocument()
  })
})
