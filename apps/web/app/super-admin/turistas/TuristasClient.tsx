'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button, Input } from '@/src/components/ui/capi'

interface TouristRow {
  id: string
  name: string
  email: string
  createdAt: string
}

function fmtDate(iso: string) {
  const d = new Date(iso)
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

export default function TuristasClient() {
  const [query, setQuery] = useState('')
  const [tourists, setTourists] = useState<TouristRow[] | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const reqId = useRef(0)

  const load = useCallback(async (q: string) => {
    const id = ++reqId.current
    const path = `/platform/tourists${q ? `?q=${encodeURIComponent(q)}` : ''}`
    try {
      const res = await fetch(`/api/proxy?path=${encodeURIComponent(path)}`, { cache: 'no-store' })
      if (!res.ok) throw new Error()
      const data = await res.json()
      if (id !== reqId.current) return
      setTourists(data.tourists ?? [])
      setLoadError(false)
    } catch {
      if (id === reqId.current) setLoadError(true)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial
    load('')
  }, [load])

  async function remove(t: TouristRow) {
    const ok = confirm(
      `Excluir a conta de turista de ${t.name} (${t.email})?\n\n` +
        'Nome, e-mail, CPF e telefone serão apagados também das reservas e avaliações, e a pessoa perde o acesso. ' +
        'O e-mail fica livre para um novo cadastro. Esta ação não pode ser desfeita.',
    )
    if (!ok) return
    setRemovingId(t.id)
    try {
      const res = await fetch(
        `/api/proxy?path=${encodeURIComponent(`/platform/tourists/${t.id}`)}`,
        {
          method: 'DELETE',
          cache: 'no-store',
        },
      )
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        throw new Error(
          typeof data?.message === 'string' ? data.message : 'Não foi possível excluir.',
        )
      }
      toast.success('Conta do turista excluída.')
      await load(query.trim())
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível excluir.')
    } finally {
      setRemovingId(null)
    }
  }

  return (
    <>
      <h1
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: '24px',
          color: 'var(--stone-900)',
          margin: '0 0 20px',
        }}
      >
        Turistas
      </h1>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          setTourists(null)
          load(query.trim())
        }}
        style={{
          display: 'flex',
          gap: '8px',
          alignItems: 'flex-end',
          marginBottom: '20px',
          maxWidth: '520px',
        }}
      >
        <div style={{ flex: 1 }}>
          <Input
            label="Buscar por nome ou e-mail"
            value={query}
            maxLength={100}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Button type="submit" variant="secondary">
          Buscar
        </Button>
      </form>
      {loadError ? (
        <p style={{ color: 'var(--stone-500)' }}>Erro ao carregar dados. Tente novamente.</p>
      ) : !tourists ? (
        <p style={{ color: 'var(--stone-500)' }}>Carregando…</p>
      ) : tourists.length === 0 ? (
        <p style={{ color: 'var(--stone-500)' }}>Nenhum turista encontrado</p>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '12px' }}>
          {tourists.map((t) => (
            <li
              key={t.id}
              style={{
                background: 'white',
                border: '1px solid var(--stone-200)',
                borderRadius: '8px',
                padding: '16px',
                display: 'flex',
                gap: '12px',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
              }}
            >
              <div>
                <p style={{ margin: 0, fontWeight: 700, color: 'var(--stone-900)' }}>{t.name}</p>
                <p style={{ margin: '2px 0 0', fontSize: '14px', color: 'var(--stone-500)' }}>
                  {t.email} · desde {fmtDate(t.createdAt)}
                </p>
              </div>
              <Button
                variant="danger"
                size="sm"
                loading={removingId === t.id}
                disabled={removingId !== null}
                onClick={() => remove(t)}
                aria-label={`Excluir turista ${t.name}`}
              >
                {removingId === t.id ? 'Excluindo…' : 'Excluir'}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
