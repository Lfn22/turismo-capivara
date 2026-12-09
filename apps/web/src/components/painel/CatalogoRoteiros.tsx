'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { Search } from 'lucide-react'
import { Alert, Button, EmptyState, Input, Media, Select, Skeleton } from '@/src/components/ui/capi'
import { callProxy, PriceLine } from '@/src/components/membership/membership-shared'

type State = 'NONE' | 'PENDING' | 'REJECTED' | 'IN'

type Item = {
  id: string
  name: string
  photo: string | null
  tenantName: string
  destinationTitle: string | null
  state: State
  price?: number
  extraGuidePrice?: number | null
}

type Catalog = {
  approved: boolean
  items: Item[]
  total: number
  page: number
  pageSize: number
  destinations: Array<{ slug: string; title: string }>
}

/**
 * "Participar de outros roteiros": todos os roteiros publicados de outros donos, para o guia
 * pedir para participar. Aceito, ele abre os próprios horários no roteiro (agenda dele).
 */
export default function CatalogoRoteiros() {
  const [q, setQ] = useState('')
  const [query, setQuery] = useState('')
  const [destination, setDestination] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<Catalog | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    let cancelled = false
    const params = new URLSearchParams({ page: String(page) })
    if (query) params.set('q', query)
    if (destination) params.set('destination', destination)
    const path = `/guides/me/package-catalog?${params.toString()}`
    fetch(`/api/proxy?path=${encodeURIComponent(path)}`, { cache: 'no-store' })
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status))
        return r.json() as Promise<Catalog>
      })
      .then((d) => {
        if (cancelled) return
        setData(d)
        setLoadError(false)
      })
      .catch(() => {
        if (!cancelled) setLoadError(true)
      })
    return () => {
      cancelled = true
    }
  }, [page, query, destination])

  function onSearch(e: FormEvent) {
    e.preventDefault()
    setPage(1)
    setQuery(q.trim())
  }

  async function request(item: Item) {
    setBusyId(item.id)
    setErrors((prev) => ({ ...prev, [item.id]: '' }))
    try {
      const { res, data: body } = await callProxy(`/packages/${item.id}/guides/me`, 'POST')
      if (!res.ok) {
        setErrors((prev) => ({
          ...prev,
          [item.id]: body?.message ?? 'Não foi possível enviar o pedido.',
        }))
        return
      }
      setData((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((i) => (i.id === item.id ? { ...i, state: 'PENDING' } : i)),
            }
          : prev,
      )
    } catch {
      setErrors((prev) => ({ ...prev, [item.id]: 'Não foi possível enviar o pedido.' }))
    } finally {
      setBusyId(null)
    }
  }

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1

  function action(item: Item) {
    const note = (text: string) => <p className="m-0 text-sm text-fg-secondary">{text}</p>
    if (!data?.approved) return note('Disponível após verificação')
    if (item.state === 'IN') return note('Você já participa ✓')
    if (item.state === 'PENDING') return note('Pedido enviado · aguardando aprovação')
    const again = item.state === 'REJECTED'
    return (
      <Button
        size="sm"
        variant="secondary"
        loading={busyId === item.id}
        disabled={busyId === item.id}
        onClick={() => request(item)}
        aria-label={`${again ? 'Pedir de novo para participar' : 'Pedir para participar'} de ${item.name}`}
      >
        {again ? 'Pedir de novo' : 'Pedir para participar'}
      </Button>
    )
  }

  return (
    <section
      id="participar"
      aria-labelledby="participar-title"
      className="mt-10 flex flex-col gap-4"
    >
      <div>
        <h2 id="participar-title" className="m-0 text-xl font-semibold text-fg">
          Participar de outros roteiros
        </h2>
        <p className="m-0 mt-1 text-fg-secondary">
          Qualquer roteiro cadastrado por uma agência ou guia pode receber você. Depois de aceito,
          você abre os seus próprios horários nele, na sua agenda.
        </p>
      </div>

      <form onSubmit={onSearch} className="grid gap-3 sm:grid-cols-[1fr_220px_auto] sm:items-end">
        <Input
          label="Buscar roteiro"
          leadingIcon={Search}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Nome do roteiro"
          maxLength={80}
        />
        <Select
          label="Destino"
          value={destination}
          onChange={(e) => {
            setPage(1)
            setDestination(e.target.value)
          }}
        >
          <option value="">Todos os destinos</option>
          {(data?.destinations ?? []).map((d) => (
            <option key={d.slug} value={d.slug}>
              {d.title}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="secondary">
          Buscar
        </Button>
      </form>

      {loadError ? (
        <Alert tone="danger" title="Erro ao carregar os roteiros. Tente novamente." />
      ) : !data ? (
        <div className="flex flex-col gap-3" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={88} radius={16} />
          ))}
        </div>
      ) : data.items.length === 0 ? (
        <EmptyState
          compact
          title="Nenhum roteiro encontrado"
          description="Tente outro nome ou outro destino."
        />
      ) : (
        <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
          {data.items.map((item) => (
            <li key={item.id} className="flex gap-3 rounded-2xl border border-line bg-surface p-4">
              <div className="w-14 flex-none">
                <Media
                  src={item.photo ?? undefined}
                  alt=""
                  ratio="1 / 1"
                  sizes="56px"
                  placeholder="mountain"
                />
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div>
                  <p className="m-0 font-semibold text-fg">{item.name}</p>
                  <p className="m-0 text-sm text-fg-secondary">
                    {[item.tenantName, item.destinationTitle].filter(Boolean).join(' · ')}
                  </p>
                </div>
                {data.approved && item.price != null ? (
                  <PriceLine
                    price={{ price: item.price, extraGuidePrice: item.extraGuidePrice ?? null }}
                  />
                ) : null}
                {action(item)}
                {errors[item.id] ? (
                  <p className="m-0 text-sm" style={{ color: 'var(--danger)' }} role="alert">
                    {errors[item.id]}
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      {data && pages > 1 ? (
        <nav aria-label="Páginas de roteiros" className="flex items-center justify-between gap-3">
          <Button
            variant="secondary"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Anterior
          </Button>
          <span className="text-sm text-fg-secondary">
            Página {page} de {pages}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={page >= pages}
            onClick={() => setPage((p) => p + 1)}
          >
            Próxima
          </Button>
        </nav>
      ) : null}
    </section>
  )
}
