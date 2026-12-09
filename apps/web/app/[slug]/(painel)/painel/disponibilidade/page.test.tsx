import { Suspense } from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'

const session = vi.hoisted(() => ({ role: 'ADMIN' }))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { user: { id: 'u1', role: session.role } } }),
}))

import DisponibilidadePage from './page'

function json(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200 })
}

function todayAt(h: number, m = 0) {
  const d = new Date()
  d.setHours(h, m, 0, 0)
  return d.toISOString()
}

type Slot = {
  id: string
  packageId: string
  startsAt: string
  maxGuides: number
  booked: number
  status: string
}

function stubApi(slots: Slot[] = [], onCreate?: (body: Record<string, unknown>) => void) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes('/manage/packages')) {
      return json({
        packages: [
          { id: 'p1', name: 'Trilha do Boqueirão', status: 'PUBLISHED', tenantSlug: 'agencia-x' },
        ],
      })
    }
    if (decodeURIComponent(url).includes('/packages/p1/assignable-guides')) {
      return json({ guides: [{ guideId: 'g1', name: 'Ana Guia' }] })
    }
    if (url.includes('/packages/p1/slots/manage')) return json(slots)
    if (url.endsWith('/packages/p1/slots') && init?.method === 'POST') {
      const body = JSON.parse(String(init.body))
      onCreate?.(body)
      return json({
        slot: {
          id: 's9',
          packageId: 'p1',
          startsAt: body.startsAt,
          maxGuides: body.maxGuides,
          booked: 0,
          status: 'OPEN',
        },
      })
    }
    return new Response('{}', { status: 404 })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

async function renderPage() {
  const params = Promise.resolve({ slug: 'agencia-x' })
  let container!: HTMLElement
  await act(async () => {
    container = render(
      <Suspense fallback={null}>
        <DisponibilidadePage params={params} />
      </Suspense>,
    ).container
  })
  return container
}

function pickToday(container: HTMLElement) {
  fireEvent.click(container.querySelector('.react-calendar__tile--now') as HTMLElement)
}

describe('DisponibilidadePage', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
    session.role = 'ADMIN'
  })

  it('oferece os guias da operadora ao abrir um novo horário', async () => {
    const fetchMock = stubApi()
    const container = await renderPage()

    // Escolhe um dia no calendário e abre o formulário de novo horário
    fireEvent.click(container.querySelector('.react-calendar__tile') as HTMLElement)
    fireEvent.click(screen.getAllByRole('button', { name: 'Adicionar horário' })[0])

    expect(await screen.findByRole('option', { name: 'Ana Guia' })).toBeInTheDocument()
    // Painel usa a rota de gestão (lotados, rascunhos, dentro do corte), não a pública
    const urls = fetchMock.mock.calls.map((c) => c[0])
    expect(urls).toContain('/api/proxy?path=/tenants/agencia-x/packages/p1/slots/manage')
  })

  it('envia maxGuides e não envia capacity/minCapacity ao salvar', async () => {
    // Congela só Date (manhã fixa) para a validação "horário no futuro" não depender da hora real
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 5, 15, 8, 0, 0))
    let body: Record<string, unknown> | undefined
    stubApi([], (b) => (body = b))
    const container = await renderPage()

    pickToday(container)
    fireEvent.click(screen.getAllByRole('button', { name: 'Adicionar horário' })[0])
    await screen.findByRole('option', { name: 'Ana Guia' })

    expect(screen.queryByLabelText(/Vagas/)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Mínimo de participantes/)).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Guia'), { target: { value: 'g1' } })
    fireEvent.change(screen.getByLabelText('Início'), { target: { value: '09:00' } })
    fireEvent.change(screen.getByLabelText('Tamanho do grupo'), { target: { value: '2' } })

    fireEvent.submit(screen.getByLabelText('Tamanho do grupo').closest('form') as HTMLFormElement)

    await waitFor(() => expect(body).toBeDefined())
    expect(body).toMatchObject({ maxGuides: 2, guideId: 'g1' })
    expect(body).not.toHaveProperty('capacity')
    expect(body).not.toHaveProperty('minCapacity')
  })

  it('mostra "Livre · até 16 pessoas" para horário livre com 2 guias', async () => {
    stubApi([
      { id: 's1', packageId: 'p1', startsAt: todayAt(12), maxGuides: 2, booked: 0, status: 'OPEN' },
    ])
    const container = await renderPage()
    pickToday(container)
    expect((await screen.findAllByText(/Livre · até 16 pessoas/)).length).toBeGreaterThan(0)
  })

  it('mostra "Reservado · 6 pessoas · 1 guia" para horário reservado', async () => {
    stubApi([
      { id: 's1', packageId: 'p1', startsAt: todayAt(12), maxGuides: 1, booked: 6, status: 'FULL' },
    ])
    const container = await renderPage()
    pickToday(container)
    expect((await screen.findAllByText(/Reservado · 6 pessoas · 1 guia\b/)).length).toBeGreaterThan(
      0,
    )
  })

  it('não fala em "vagas" (legenda e descrição no modelo de grupo)', async () => {
    stubApi([
      { id: 's1', packageId: 'p1', startsAt: todayAt(12), maxGuides: 1, booked: 0, status: 'OPEN' },
    ])
    await renderPage()
    expect(screen.queryByText(/vagas/i)).toBeNull()
    expect(screen.getAllByText('Livre').length).toBeGreaterThan(0)
  })

  // Datas fixas em 2030: não dependem do dia de hoje nem do fuso da máquina
  const slotAt = (id: string, startsAt: string) => ({
    id,
    packageId: 'p1',
    startsAt,
    maxGuides: 1,
    booked: 0,
    status: 'OPEN',
  })

  it('horário das 22h de São Paulo aparece no próprio dia, não no seguinte', async () => {
    stubApi([slotAt('s1', '2030-01-11T01:00:00.000Z')]) // 22h de 10/01 em São Paulo
    await renderPage()
    await waitFor(() => expect(screen.getByRole('region', { name: /10 de janeiro/ })).toBeTruthy())
    expect(screen.queryByRole('region', { name: /11 de janeiro/ })).toBeNull()
  })

  it('horário das 21h em ponto (meia-noite UTC) fica no dia de São Paulo', async () => {
    stubApi([slotAt('s1', '2030-01-11T00:00:00.000Z')])
    await renderPage()
    await waitFor(() => expect(screen.getByRole('region', { name: /10 de janeiro/ })).toBeTruthy())
    expect(screen.queryByRole('region', { name: /11 de janeiro/ })).toBeNull()
  })

  it('horários das 9h e das 22h do mesmo dia ficam no mesmo grupo', async () => {
    stubApi([slotAt('s1', '2030-01-10T12:00:00.000Z'), slotAt('s2', '2030-01-11T01:00:00.000Z')])
    await renderPage()
    await waitFor(() =>
      expect(screen.getAllByRole('region', { name: /10 de janeiro/ })).toHaveLength(1),
    )
    expect(screen.queryByRole('region', { name: /11 de janeiro/ })).toBeNull()
  })

  it('horário à 00h30 de São Paulo fica no dia em que começa', async () => {
    stubApi([slotAt('s1', '2030-01-11T03:30:00.000Z')])
    await renderPage()
    await waitFor(() => expect(screen.getByRole('region', { name: /11 de janeiro/ })).toBeTruthy())
    expect(screen.queryByRole('region', { name: /10 de janeiro/ })).toBeNull()
  })

  it('tamanho do grupo em pessoas, com (i); sem campo Fim (a API não usa)', async () => {
    stubApi()
    const container = await renderPage()
    fireEvent.click(container.querySelector('.react-calendar__tile') as HTMLElement)
    fireEvent.click(screen.getAllByRole('button', { name: 'Adicionar horário' })[0])
    await screen.findByRole('option', { name: 'Ana Guia' })

    expect(screen.queryByLabelText('Fim')).toBeNull()
    const opts = Array.from(
      (screen.getByLabelText('Tamanho do grupo') as HTMLSelectElement).options,
    ).map((o) => o.textContent)
    expect(opts).toEqual([
      'Até 8 pessoas (1 guia)',
      'Até 16 pessoas (2 guias)',
      'Até 24 pessoas (3 guias)',
      'Até 32 pessoas (4 guias)',
      'Até 40 pessoas (5 guias)',
    ])
    fireEvent.click(screen.getByRole('button', { name: 'Mais informações sobre Tamanho do grupo' }))
    expect(screen.getByText(/Cada guia atende até 8 pessoas/)).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Mais informações sobre Início' }),
    ).toBeInTheDocument()
  })

  it('legenda tem (i) explicando os números', async () => {
    stubApi()
    await renderPage()
    // A legenda fica no calendário (no celular, escondido na visão Lista)
    fireEvent.click(screen.getByRole('tab', { name: 'Calendário' }))
    fireEvent.click(screen.getByRole('button', { name: 'Mais informações sobre a legenda' }))
    expect(screen.getByText(/"Até N pessoas" = guias × 8/)).toBeInTheDocument()
  })
})

describe('DisponibilidadePage — guia', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
    session.role = 'ADMIN'
  })

  function stubGuide(
    pkgs: { own: unknown[]; participating: unknown[] },
    opts: {
      approved?: boolean
      onCreate?: (url: string, body: Record<string, unknown>) => void
    } = {},
  ) {
    const fetchMock = vi.fn(async (raw: string, init?: RequestInit) => {
      const url = decodeURIComponent(raw)
      if (url.includes('/guides/me/packages')) return json(pkgs)
      if (url.includes('/guides/me/memberships')) {
        return json({
          approved: opts.approved ?? true,
          packages: [],
          destinations: [],
          conductorPackageIds: [],
        })
      }
      if (url.includes('/slots/manage')) return json([])
      if (url.endsWith('/slots') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body))
        opts.onCreate?.(url, body)
        return json({
          id: 's9',
          packageId: 'p-y',
          startsAt: body.startsAt,
          maxGuides: 1,
          booked: 0,
          status: 'OPEN',
        })
      }
      return new Response('{}', { status: 404 })
    })
    vi.stubGlobal('fetch', fetchMock)
    return fetchMock
  }

  const own = {
    id: 'p-own',
    name: 'Meu roteiro',
    tenantSlug: 'agencia-x',
    tenantName: 'Eu',
    status: 'PUBLISHED',
  }
  const alheio = {
    id: 'p-y',
    name: 'Trilha do Y',
    tenantSlug: 'agencia-y',
    tenantName: 'Agência Y',
    status: 'PUBLISHED',
  }

  it('lista roteiros próprios e em que participa, cada um no tenant dele; sem campo Guia', async () => {
    session.role = 'CONDUTOR'
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 5, 15, 8, 0, 0))
    let created: { url: string; body: Record<string, unknown> } | undefined
    const fetchMock = stubGuide(
      { own: [own], participating: [alheio] },
      { onCreate: (url, body) => (created = { url, body }) },
    )
    const container = await renderPage()

    const urls = fetchMock.mock.calls.map((c) => decodeURIComponent(c[0] as string))
    expect(urls).toContain('/api/proxy?path=/tenants/agencia-x/packages/p-own/slots/manage')
    expect(urls).toContain('/api/proxy?path=/tenants/agencia-y/packages/p-y/slots/manage')
    expect(urls.some((u) => u.includes('/manage/packages'))).toBe(false)

    pickToday(container)
    fireEvent.click(screen.getAllByRole('button', { name: 'Adicionar horário' })[0])
    expect(
      await screen.findByRole('option', { name: 'Trilha do Y · Agência Y' }),
    ).toBeInTheDocument()
    expect(screen.queryByLabelText('Guia')).toBeNull()

    fireEvent.change(screen.getByLabelText('Roteiro'), { target: { value: 'p-y' } })
    fireEvent.change(screen.getByLabelText('Início'), { target: { value: '09:00' } })
    fireEvent.submit(screen.getByLabelText('Início').closest('form') as HTMLFormElement)

    await waitFor(() => expect(created).toBeDefined())
    expect(created!.url).toContain('/tenants/agencia-y/packages/p-y/slots')
    expect(created!.body).not.toHaveProperty('guideId')
    expect(urls.some((u) => u.includes('assignable-guides'))).toBe(false)
  })

  it('um roteiro que falha (ex.: aceite revogado) não derruba a agenda dos outros', async () => {
    session.role = 'CONDUTOR'
    const fetchMock = vi.fn(async (raw: string) => {
      const url = decodeURIComponent(raw)
      if (url.includes('/guides/me/packages')) return json({ own: [own], participating: [alheio] })
      if (url.includes('/guides/me/memberships')) return json({ approved: true })
      if (url.includes('/p-own/slots/manage')) {
        return json([
          {
            id: 's1',
            packageId: 'p-own',
            startsAt: '2030-01-10T12:00:00.000Z',
            maxGuides: 1,
            booked: 0,
            status: 'OPEN',
          },
        ])
      }
      if (url.includes('/p-y/slots/manage')) return new Response('{}', { status: 403 })
      return new Response('{}', { status: 404 })
    })
    vi.stubGlobal('fetch', fetchMock)
    await renderPage()

    await waitFor(() => expect(screen.getByRole('region', { name: /10 de janeiro/ })).toBeTruthy())
    expect(screen.queryByText(/Erro ao carregar/)).toBeNull()
  })

  it('sem roteiros: aviso com os caminhos para criar ou participar', async () => {
    session.role = 'CONDUTOR'
    stubGuide({ own: [], participating: [] })
    await renderPage()

    expect(
      await screen.findByText('Você ainda não tem roteiros para abrir horários'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Criar roteiro/ })).toHaveAttribute(
      'href',
      '/agencia-x/painel/roteiros/novo',
    )
    expect(screen.getByRole('link', { name: /Participar de um roteiro/ })).toHaveAttribute(
      'href',
      '/agencia-x/painel/roteiros#participar',
    )
  })

  it('guia ainda não verificado vê o aviso de verificação', async () => {
    session.role = 'CONDUTOR'
    stubGuide({ own: [own], participating: [] }, { approved: false })
    await renderPage()
    expect(await screen.findByText(/aguardando a verificação da equipe/)).toBeInTheDocument()
  })
})
