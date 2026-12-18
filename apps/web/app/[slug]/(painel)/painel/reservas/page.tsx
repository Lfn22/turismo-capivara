'use client'
import { use, useState, useEffect, useCallback } from 'react'
import { useSession } from 'next-auth/react'
import { painelEyebrow } from '@/lib/painel'
import { toast } from 'sonner'
import { CalendarDays, Check, Mail, Users, X } from 'lucide-react'
import {
  Alert,
  Avatar,
  Badge,
  Button,
  ListGroup,
  ListRow,
  Modal,
  PageHeader,
  Skeleton,
  StatusBadge,
  Tabs,
  type TabItem,
} from '@/src/components/ui/capi'
import CancelDialog from '@/src/components/ui/CancelDialog'
import EmptyState from '@/src/components/ui/EmptyState'
import { bookingValueReais } from '@/src/lib/group-price'

interface Booking {
  id: string
  customerName: string
  customerEmail: string
  pax: number
  guides?: number
  isPrivate?: boolean
  amount?: number | string | null
  status: string
  createdAt: string
  /** PIX fixo (chave da CAPI): só a equipe CAPI (super-admin) confirma o pagamento */
  pixFixo?: boolean
  slot: {
    startsAt: string
    package: { name: string; price: string | number }
  }
  /** Agência dona do roteiro (guia participante: pode ser outra que a do painel) */
  tenant?: { slug: string; name: string }
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  })
}

function formatBRL(n: number) {
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function bookingValue(b: Booking) {
  const value = bookingValueReais(b)
  return value == null ? null : formatBRL(value)
}

function pessoas(n: number) {
  return `${n} ${n === 1 ? 'pessoa' : 'pessoas'}`
}

function guias(n: number) {
  return `${n} ${n === 1 ? 'guia' : 'guias'}`
}

/** "12 pessoas · 2 guias" (omite guias em dados antigos sem o campo). */
function groupLabel(b: Booking) {
  return b.guides ? `${pessoas(b.pax)} · ${guias(b.guides)}` : pessoas(b.pax)
}

const STATUS_TABS: Array<{ value: string; label: string }> = [
  { value: 'ALL', label: 'Todas' },
  { value: 'PENDING', label: 'Pendentes' },
  { value: 'CONFIRMED', label: 'Confirmadas' },
  { value: 'CHECKED_IN', label: 'Check-in' },
  { value: 'COMPLETED', label: 'Concluídas' },
  { value: 'CANCELLED', label: 'Canceladas' },
]

export default function ReservasPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params)
  const { data: session } = useSession()
  const role = session?.user?.role

  const [bookings, setBookings] = useState<Booking[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false)
  const [pendingCancelId, setPendingCancelId] = useState<string | null>(null)
  const [detailId, setDetailId] = useState<string | null>(null)
  // Momento em que o detalhe foi aberto (Date.now() não pode rodar durante a renderização)
  const [openedAt, setOpenedAt] = useState(0)

  const bookingsEndpoint =
    // Agência pagina (padrão 20): pede o máximo da API para as abas/contagens não truncarem
    role === 'CONDUTOR'
      ? `/tenants/${slug}/guides/me/bookings`
      : `/tenants/${slug}/bookings?limit=100`

  const loadBookings = useCallback(() => {
    setLoading(true)
    setError(null)
    fetch(`/api/proxy?path=${encodeURIComponent(bookingsEndpoint)}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      })
      // Agência: resposta paginada { data }; guia (guides/me/bookings): { bookings }
      .then((data) => setBookings(data.data ?? data.bookings ?? []))
      .catch(() => setError('Erro ao carregar dados. Tente novamente.'))
      .finally(() => setLoading(false))
  }, [bookingsEndpoint])

  useEffect(() => {
    if (!role) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carrega as reservas quando a sessão chega; a mesma função é reusada pelo botão de tentar de novo
    loadBookings()
  }, [slug, role, loadBookings])

  // Confirmar/cancelar vão para a agência dona da reserva
  const tenantOf = (id: string) => bookings.find((b) => b.id === id)?.tenant?.slug ?? slug

  async function handleConfirm(id: string) {
    setActionLoading(id)
    const prevBookings = bookings
    setBookings((prev) => prev.map((b) => (b.id === id ? { ...b, status: 'CONFIRMED' } : b)))
    try {
      const res = await fetch(`/api/proxy?path=/tenants/${tenantOf(id)}/bookings/${id}/confirm`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.message ?? 'Erro ao processar.')
      }
      toast.success('Reserva confirmada.')
    } catch (err) {
      setBookings(prevBookings)
      toast.error(err instanceof Error ? err.message : 'Erro ao processar.')
    } finally {
      setActionLoading(null)
    }
  }

  function handleCancel(id: string) {
    setPendingCancelId(id)
    setCancelDialogOpen(true)
  }

  async function executeCancel() {
    if (!pendingCancelId) return
    const id = pendingCancelId
    setCancelDialogOpen(false)
    setPendingCancelId(null)
    setActionLoading(id)
    const prevBookings = bookings
    setBookings((prev) => prev.map((b) => (b.id === id ? { ...b, status: 'CANCELLED' } : b)))
    try {
      const res = await fetch(`/api/proxy?path=/tenants/${tenantOf(id)}/bookings/${id}/cancel`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.message ?? 'Erro ao processar.')
      }
      toast.success('Reserva cancelada.')
    } catch (err) {
      setBookings(prevBookings)
      toast.error(err instanceof Error ? err.message : 'Erro ao processar.')
    } finally {
      setActionLoading(null)
    }
  }

  const filtered =
    statusFilter === 'ALL' ? bookings : bookings.filter((b) => b.status === statusFilter)

  const tabs: TabItem[] = STATUS_TABS.map((t) => ({
    ...t,
    count:
      loading || error
        ? undefined
        : t.value === 'ALL'
          ? bookings.length
          : bookings.filter((b) => b.status === t.value).length,
  }))

  const detail = detailId ? (bookings.find((b) => b.id === detailId) ?? null) : null
  const awaitingCapi = detail?.status === 'PENDING' && !!detail.pixFixo
  const canConfirm = detail?.status === 'PENDING' && !awaitingCapi
  // Depois da partida não há cancelamento nem estorno (a API responde 422)
  const started = !!detail?.slot?.startsAt && new Date(detail.slot.startsAt).getTime() <= openedAt
  const canCancel = !started && (detail?.status === 'PENDING' || detail?.status === 'CONFIRMED')

  return (
    <>
      <PageHeader
        eyebrow={painelEyebrow(session?.user?.role)}
        title="Reservas"
        description="Confirme, acompanhe e cancele as reservas dos seus roteiros."
      />

      <Tabs
        items={tabs}
        value={statusFilter}
        onChange={setStatusFilter}
        label="Filtrar por status"
        className="mb-4"
      />

      {loading ? (
        <ListGroup>
          {[...Array(4)].map((_, i) => (
            <div key={i} className="capi-row" aria-hidden="true">
              <Skeleton width={40} height={40} radius={999} />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton width="55%" height={14} />
                <Skeleton width="80%" height={12} />
              </div>
              <Skeleton width={72} height={22} radius={999} />
            </div>
          ))}
        </ListGroup>
      ) : error ? (
        <Alert
          tone="danger"
          title={error}
          action={
            <Button variant="secondary" size="sm" onClick={loadBookings}>
              Tentar novamente
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <ListGroup>
          <EmptyState
            title="Nenhuma reserva encontrada"
            description="Divulgue o link da sua página para receber as primeiras reservas."
            ctaLabel="Copiar link"
            onCtaClick={() => {
              navigator.clipboard.writeText(window.location.origin + '/' + slug)
              toast.success('Link copiado!')
            }}
          />
        </ListGroup>
      ) : (
        <ListGroup>
          {filtered.map((b) => (
            <ListRow
              key={b.id}
              onClick={() => {
                setDetailId(b.id)
                setOpenedAt(Date.now())
              }}
              leading={<Avatar name={b.customerName} size={40} />}
              title={`${b.customerName} · ${groupLabel(b)}`}
              subtitle={`${b.slot?.package?.name ?? ''} · ${formatDate(b.slot?.startsAt)}`}
              trailing={
                <span className="inline-flex items-center gap-1.5">
                  {b.isPrivate && <Badge tone="brand">Privativo</Badge>}
                  <StatusBadge status={b.status} />
                </span>
              }
              meta={bookingValue(b)}
            />
          ))}
        </ListGroup>
      )}

      {/* Detalhe da reserva — sheet no celular, caixa centrada a partir de 640px */}
      <Modal
        open={detail !== null}
        onClose={() => setDetailId(null)}
        title={detail?.customerName ?? 'Reserva'}
        description={detail?.slot?.package?.name}
        footer={
          detail && (canConfirm || canCancel) ? (
            <>
              {canCancel && (
                <Button
                  variant="secondary"
                  iconLeft={X}
                  disabled={actionLoading === detail.id}
                  aria-label={`Cancelar reserva de ${detail.customerName}`}
                  onClick={() => {
                    const id = detail.id
                    setDetailId(null)
                    handleCancel(id)
                  }}
                >
                  Cancelar reserva
                </Button>
              )}
              {canConfirm && (
                <Button
                  iconLeft={Check}
                  loading={actionLoading === detail.id}
                  aria-label={`Confirmar reserva de ${detail.customerName}`}
                  onClick={() => handleConfirm(detail.id)}
                >
                  Confirmar reserva
                </Button>
              )}
            </>
          ) : undefined
        }
      >
        {awaitingCapi && (
          <Alert tone="info" className="mb-4">
            Aguardando confirmação do pagamento pela equipe CAPI
          </Alert>
        )}
        {detail && (
          <dl className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-fg-secondary text-sm">Status</dt>
              <dd>
                <StatusBadge status={detail.status} />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-fg-secondary text-sm inline-flex items-center gap-2">
                <CalendarDays size={16} strokeWidth={1.75} aria-hidden="true" />
                Data e hora
              </dt>
              <dd className="text-fg font-semibold">{formatDate(detail.slot?.startsAt)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-fg-secondary text-sm inline-flex items-center gap-2">
                <Users size={16} strokeWidth={1.75} aria-hidden="true" />
                Pessoas
              </dt>
              <dd className="text-fg font-semibold">
                {groupLabel(detail)}
                {detail.isPrivate && ' · Privativo'}
              </dd>
            </div>
            {detail.customerEmail && (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-fg-secondary text-sm inline-flex items-center gap-2">
                  <Mail size={16} strokeWidth={1.75} aria-hidden="true" />
                  E-mail
                </dt>
                <dd className="text-fg font-semibold min-w-0 truncate">
                  <a href={`mailto:${detail.customerEmail}`} className="text-fg-primary">
                    {detail.customerEmail}
                  </a>
                </dd>
              </div>
            )}
            {bookingValue(detail) && (
              <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
                <dt className="text-fg-secondary text-sm">Valor estimado</dt>
                <dd className="text-fg font-bold">{bookingValue(detail)}</dd>
              </div>
            )}
          </dl>
        )}
      </Modal>

      {/* Cancel confirmation dialog */}
      <CancelDialog
        open={cancelDialogOpen}
        onOpenChange={setCancelDialogOpen}
        onConfirm={executeCancel}
        loading={actionLoading === pendingCancelId}
      />
    </>
  )
}
