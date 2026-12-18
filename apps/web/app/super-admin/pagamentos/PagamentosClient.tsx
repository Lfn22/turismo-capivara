'use client'
import { useEffect, useState } from 'react'
import { Check, RotateCw, Wallet } from 'lucide-react'
import {
  Alert,
  Button,
  EmptyState,
  ListGroup,
  Modal,
  PageHeader,
  Skeleton,
} from '@/src/components/ui/capi'

/** Item de GET /admin/pix-bookings (reserva PIX fixo aguardando conferência no extrato) */
interface PixBooking {
  id: string
  tenantSlug: string
  customerName: string
  customerEmail: string
  customerPhone: string | null
  pax: number
  amount: number
  createdAt: string
  expiresAt: string
  packageName: string
  slotStartsAt: string
}

const proxy = (path: string) => `/api/proxy?path=${encodeURIComponent(path)}`

// Mesmo código de 6 caracteres usado no checkout e em "Minha reserva"
const bookingCode = (id: string) => id.slice(-6).toUpperCase()

function formatBRL(n: number) {
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  })
}

async function errorMessage(res: Response, fallback: string) {
  const data = (await res.json().catch(() => null)) as { message?: string } | null
  return data?.message ?? fallback
}

export default function PagamentosClient() {
  const [bookings, setBookings] = useState<PixBooking[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [confirming, setConfirming] = useState<PixBooking | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function load() {
    fetch(proxy('/admin/pix-bookings'))
      .then((r) => {
        if (!r.ok) throw new Error()
        return r.json() as Promise<{ bookings?: PixBooking[] }>
      })
      .then((data) => setBookings(data.bookings ?? []))
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false))
  }

  // Só atualiza estado nos callbacks da promise
  useEffect(load, [])

  function retry() {
    setLoadError(false)
    setLoading(true)
    load()
  }

  async function confirmPayment() {
    if (!confirming) return
    const b = confirming
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(proxy(`/tenants/${b.tenantSlug}/bookings/${b.id}/confirm`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
      })
      if (!res.ok) {
        setError(await errorMessage(res, 'Não foi possível confirmar o pagamento. Tente de novo.'))
        return
      }
      setBookings((prev) => prev.filter((x) => x.id !== b.id))
      setConfirming(null)
    } catch {
      setError('Não foi possível confirmar o pagamento. Verifique sua conexão.')
    } finally {
      setBusy(false)
    }
  }

  function closeDialog() {
    if (busy) return
    setConfirming(null)
    setError(null)
  }

  return (
    <>
      <PageHeader
        eyebrow="Financeiro"
        title="Pagamentos PIX"
        description="Reservas pagas por PIX direto para a CAPI. Confira o valor e o código da reserva no extrato antes de confirmar."
      />
      {loading ? (
        <ListGroup>
          {[1, 2].map((i) => (
            <div key={i} className="capi-row" aria-hidden="true">
              <div className="capi-row__main flex flex-col gap-2">
                <Skeleton width="50%" height={14} />
                <Skeleton width="30%" height={12} />
              </div>
            </div>
          ))}
        </ListGroup>
      ) : loadError ? (
        <Alert
          tone="danger"
          title="Erro ao carregar pagamentos."
          action={
            <Button variant="secondary" size="sm" iconLeft={RotateCw} onClick={retry}>
              Tentar novamente
            </Button>
          }
        >
          Verifique sua conexão e tente de novo.
        </Alert>
      ) : bookings.length === 0 ? (
        <ListGroup>
          <EmptyState icon={Wallet} title="Nenhum PIX aguardando confirmação" />
        </ListGroup>
      ) : (
        <ListGroup>
          {bookings.map((b) => (
            <div
              key={b.id}
              className="capi-row flex-col gap-3"
              style={{ alignItems: 'stretch' }}
              data-testid={`pix-${b.id}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="capi-row__sub">Código da reserva</p>
                  <p className="m-0 font-mono text-2xl font-bold tracking-widest text-fg">
                    {bookingCode(b.id)}
                  </p>
                </div>
                <p className="m-0 text-xl font-bold text-fg">{formatBRL(b.amount)}</p>
              </div>
              <div className="flex flex-col gap-1 text-sm">
                <p className="m-0 font-semibold text-fg">{b.customerName}</p>
                <p className="m-0 text-fg-secondary">
                  {b.customerEmail}
                  {b.customerPhone ? ` · ${b.customerPhone}` : ''}
                </p>
                <p className="m-0">
                  {b.packageName} · {formatDateTime(b.slotStartsAt)} · {b.pax}{' '}
                  {b.pax === 1 ? 'pessoa' : 'pessoas'}
                </p>
                <p className="m-0 text-fg-secondary">
                  Criada em {formatDateTime(b.createdAt)} · Expira em {formatDateTime(b.expiresAt)}
                </p>
              </div>
              <div>
                <Button
                  size="sm"
                  iconLeft={Check}
                  aria-label={`Confirmar pagamento da reserva ${bookingCode(b.id)}`}
                  onClick={() => {
                    setError(null)
                    setConfirming(b)
                  }}
                >
                  Confirmar pagamento
                </Button>
              </div>
            </div>
          ))}
        </ListGroup>
      )}

      <Modal
        open={confirming !== null}
        onClose={closeDialog}
        title="Confirmar pagamento?"
        description={
          confirming
            ? `Reserva ${bookingCode(confirming.id)} · ${formatBRL(confirming.amount)}`
            : undefined
        }
        footer={
          <>
            <Button variant="secondary" onClick={closeDialog} disabled={busy}>
              Voltar
            </Button>
            <Button iconLeft={Check} loading={busy} onClick={() => void confirmPayment()}>
              Sim, o PIX caiu
            </Button>
          </>
        }
      >
        <p className="m-0 text-sm">
          Confirme só depois de achar no extrato um PIX desse valor com o código da reserva. A
          reserva passa a confirmada e o turista recebe um e-mail.
        </p>
        {error ? (
          <Alert tone="danger" className="mt-3">
            {error}
          </Alert>
        ) : null}
      </Modal>
    </>
  )
}
