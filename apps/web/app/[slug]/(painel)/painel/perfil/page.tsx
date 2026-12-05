'use client'
import { useState, useEffect, useCallback } from 'react'
import { useSession } from 'next-auth/react'
import { painelEyebrow } from '@/lib/painel'
import BackButton from '@/src/components/ui/BackButton'
import { PhotoUploadArea } from '@/src/components/ui/PhotoUploadArea'
import { AvatarPicker } from '@/src/components/ui/AvatarPicker'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { toast } from 'sonner'
import { MapPin, ShieldCheck } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Input,
  ListGroup,
  ListRow,
  PageHeader,
  Skeleton,
  Textarea,
} from '@/src/components/ui/capi'
import { callProxy } from '@/src/components/membership/membership-shared'
import { guideShareUrl } from '@/src/lib/share-link'

interface GuideProfileData {
  id: string
  bio: string | null
  photoUrl: string | null
  especialidades: string[]
  regioes: string[]
  portfolioPhotos: string[]
  user: {
    id: string
    name: string
    email: string
    approvalStatus: string
    cpf?: string | null
  }
}

interface Memberships {
  destinations: { slug: string; title: string }[]
  packages: {
    id: string
    name: string
    destinationSlug: string | null
    state: 'PENDING' | 'REJECTED' | 'IN'
    rejectionReason: string | null
  }[]
}

function membershipBadge(state: 'PENDING' | 'REJECTED' | 'IN', reason: string | null) {
  if (state === 'PENDING') return 'Aguardando aprovação'
  if (state === 'REJECTED') return `Recusado: ${reason ?? ''}`
  return 'Você atua aqui ✓'
}

export default function PerfilPage({ params }: { params: Promise<{ slug: string }> }) {
  const { data: session, update: updateSession } = useSession()
  const router = useRouter()
  const sessionUserId = session?.user?.id ?? ''

  const [slug, setSlug] = useState('')
  const [profile, setProfile] = useState<GuideProfileData | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)

  const [memberships, setMemberships] = useState<Memberships | null>(null)
  const [leavingId, setLeavingId] = useState<string | null>(null)
  const [leaveError, setLeaveError] = useState<string | null>(null)

  // Form fields
  const [bio, setBio] = useState('')
  const [especialidades, setEspecialidades] = useState('')
  const [regioes, setRegioes] = useState('')
  const [portfolioPhotos, setPortfolioPhotos] = useState<string[]>([])
  // Save state
  const [saving, setSaving] = useState(false)
  const [saveSuccess, setSaveSuccess] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const [shareUrl, setShareUrl] = useState('')
  const [linkCopied, setLinkCopied] = useState(false)

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- window.location só existe no navegador, depois da hidratação
    if (profile?.id) setShareUrl(guideShareUrl(window.location.origin, profile.id))
  }, [profile?.id])

  async function copyShareUrl() {
    try {
      await navigator.clipboard.writeText(shareUrl)
      setLinkCopied(true)
      setTimeout(() => setLinkCopied(false), 3000)
    } catch {
      ;(document.getElementById('share-link') as HTMLInputElement | null)?.select()
    }
  }

  // Unwrap params Promise (Next.js 16 Client Components)
  useEffect(() => {
    Promise.resolve(params).then(({ slug: s }) => setSlug(s))
  }, [params])

  useEffect(() => {
    if (!slug) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carrega dados ao montar; o estado de carregamento precisa reiniciar a cada busca
    setLoading(true)
    setLoadError(false)

    fetch('/api/proxy?path=/guides/me')
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.json()
      })
      .then((data) => {
        const p = data.profile ?? {}
        setProfile({
          id: p.id ?? '',
          bio: p.bio ?? null,
          photoUrl: p.photoUrl ?? null,
          especialidades: p.especialidades ?? [],
          regioes: p.regioes ?? [],
          portfolioPhotos: p.portfolioPhotos ?? [],
          user: {
            id: sessionUserId,
            name: session?.user?.name ?? '',
            email: session?.user?.email ?? '',
            approvalStatus: data.approvalStatus,
          },
        })
        setBio(p.bio ?? '')
        setEspecialidades((p.especialidades ?? []).join(', '))
        setRegioes((p.regioes ?? []).join(', '))
        setPortfolioPhotos(p.portfolioPhotos ?? [])
      })
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false))
  }, [slug, sessionUserId])

  const loadMemberships = useCallback(
    () =>
      fetch('/api/proxy?path=/guides/me/memberships')
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => data && setMemberships(data))
        .catch(() => {}),
    [],
  )

  useEffect(() => {
    void loadMemberships()
  }, [loadMemberships])

  // Sair (ou cancelar o pedido) de um roteiro — funciona também para rascunho/arquivado, que não têm página pública
  async function leavePackage(p: Memberships['packages'][number]) {
    const text =
      p.state === 'PENDING'
        ? 'Deseja cancelar o pedido?'
        : 'Deseja mesmo deixar de atuar neste roteiro? Suas datas futuras nele serão canceladas e as reservas pagas, estornadas aos clientes.'
    if (!window.confirm(text)) return
    setLeavingId(p.id)
    setLeaveError(null)
    try {
      const { res, data } = await callProxy(`/packages/${p.id}/guides/me`, 'DELETE')
      if (!res.ok) {
        setLeaveError(data?.message ?? 'Não foi possível concluir a ação.')
        return
      }
      await loadMemberships()
    } catch {
      setLeaveError('Não foi possível concluir a ação.')
    } finally {
      setLeavingId(null)
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setSaveError(null)
    setSaveSuccess(false)

    try {
      const res = await fetch(`/api/proxy?path=/tenants/${slug}/guides/me/profile`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          bio: bio || null,
          especialidades: especialidades
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          regioes: regioes
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          portfolioPhotos,
        }),
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: 'Erro ao salvar' }))
        throw new Error(err.message ?? 'Erro ao salvar')
      }

      setSaveSuccess(true)
      setTimeout(() => setSaveSuccess(false), 3000)
    } catch (err) {
      setSaveError(
        (err instanceof Error ? err.message : null) ?? 'Não foi possível salvar. Tente novamente.',
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleUploadPhoto(file: File) {
    const form = new FormData()
    form.append('file', file)
    const res = await fetch('/api/uploads/photos?folder=guides', { method: 'POST', body: form })
    if (!res.ok) throw new Error('Falha ao enviar foto')
    const data = await res.json()
    const url = data.url
    if (!url) throw new Error('URL não retornada')
    setPortfolioPhotos((prev) => [...prev, url])
  }

  // Foto do guia = GuideProfile.photoUrl; /account/me grava nela e a sessão reflete no menu da conta/sidebar
  async function handleAvatarChange(photoUrl: string | null) {
    const res = await fetch(`/api/proxy?path=${encodeURIComponent('/account/me')}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ photoUrl }),
    })
    const data = await res.json().catch(() => null)
    if (!res.ok) throw new Error(data?.message ?? 'Não foi possível salvar a foto.')
    setProfile((prev) => (prev ? { ...prev, photoUrl: data?.photoUrl ?? null } : prev))
    await updateSession()
    router.refresh()
    toast.success(photoUrl ? 'Foto atualizada.' : 'Foto removida.')
  }

  function handleRemovePhoto(url: string) {
    setPortfolioPhotos((prev) => prev.filter((u) => u !== url))
  }

  const isApproved = profile?.user?.approvalStatus === 'APPROVED'
  const approvalStatus = profile?.user?.approvalStatus
  const approvalAlert =
    approvalStatus === 'APPROVED'
      ? {
          tone: 'success' as const,
          title: 'Perfil aprovado',
          text: 'Seu perfil está visível para os turistas no marketplace.',
        }
      : approvalStatus === 'REJECTED'
        ? {
            tone: 'danger' as const,
            title: 'Perfil não aprovado',
            text: 'Revise suas informações e fale com o suporte para uma nova análise.',
          }
        : approvalStatus
          ? {
              tone: 'warning' as const,
              title: 'Perfil em análise',
              text: 'Enquanto a equipe revisa seu cadastro, complete a bio, as especialidades e o portfólio.',
            }
          : null

  const parseList = (value: string) =>
    value
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean)
  const especialidadesList = parseList(especialidades)
  const regioesList = parseList(regioes)

  return (
    <div className="capi-container capi-container--text" style={{ paddingInline: 0 }}>
      <style precedence="default">{`
        .perfil-id {
          display: flex;
          align-items: center;
          gap: var(--space-4);
          margin-bottom: var(--space-6);
          padding: var(--space-5);
          border: 1px solid var(--border);
          border-radius: var(--radius-lg);
          background: var(--surface);
          font-family: var(--font-sans);
        }
        .perfil-id__name { margin: 0; font-size: 18px; font-weight: 600; line-height: 1.3; color: var(--text); overflow-wrap: anywhere; }
        .perfil-id__email { margin: 2px 0 0; font-size: 14px; color: var(--text-secondary); overflow-wrap: anywhere; }
        .perfil-id__badge { margin-top: var(--space-2); }
        .perfil-form {
          display: flex;
          flex-direction: column;
          gap: var(--space-8);
          padding-bottom: calc(var(--space-20) + var(--space-4));
          font-family: var(--font-sans);
        }
        @media (min-width: 768px) { .perfil-form { padding-bottom: 0; } }
        .perfil-section { display: flex; flex-direction: column; gap: var(--space-5); min-width: 0; }
        .perfil-section + .perfil-section { padding-top: var(--space-8); border-top: 1px solid var(--border); }
        .perfil-head { display: flex; flex-direction: column; gap: var(--space-1); }
        .perfil-title { margin: 0; font-size: 18px; font-weight: 600; line-height: 1.35; color: var(--text); }
        .perfil-desc { margin: 0; font-size: 14px; line-height: 1.5; color: var(--text-secondary); }
        .perfil-tags { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-top: calc(var(--space-2) * -1); }
        .perfil-bar {
          position: fixed;
          left: 0;
          right: 0;
          bottom: calc(var(--bottombar-height) + env(safe-area-inset-bottom, 0px));
          z-index: var(--z-sticky);
          display: flex;
          padding: var(--space-3) var(--space-4);
          background: var(--surface);
          border-top: 1px solid var(--border);
          box-shadow: var(--shadow-md);
        }
        .perfil-bar .capi-btn { flex: 1; }
        @media (min-width: 768px) {
          .perfil-bar {
            position: static;
            justify-content: flex-end;
            padding: var(--space-6) 0 0;
            background: transparent;
            box-shadow: none;
          }
          .perfil-bar .capi-btn { flex: 0 0 auto; }
        }
      `}</style>

      <BackButton fallbackHref={slug ? `/${slug}/painel` : '/'} />

      <PageHeader
        eyebrow={painelEyebrow(session?.user?.role)}
        title="Meu perfil"
        description="Como os turistas veem você na sua página de guia."
      />

      {loading ? (
        <div aria-busy="true">
          <div className="perfil-id">
            <Skeleton width={80} height={80} radius={999} />
            <div
              style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}
            >
              <Skeleton width="60%" height={18} />
              <Skeleton width="40%" height={14} />
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}
              >
                <Skeleton width={120} height={14} />
                <Skeleton height={48} radius={12} />
              </div>
            ))}
          </div>
        </div>
      ) : loadError ? (
        <Alert tone="danger" title="Não foi possível carregar seu perfil">
          Recarregue a página para tentar de novo.
        </Alert>
      ) : (
        <>
          <div className="perfil-id">
            <AvatarPicker
              name={profile?.user?.name}
              src={profile?.photoUrl}
              size={80}
              verified={isApproved}
              folder={session?.user?.role === 'CONDUTOR' ? 'guides' : 'avatars'}
              onChange={handleAvatarChange}
            >
              <div style={{ minWidth: 0 }}>
                <p className="perfil-id__name">{profile?.user?.name || 'Guia'}</p>
                {profile?.user?.email ? (
                  <p className="perfil-id__email">{profile.user.email}</p>
                ) : null}
                {/* GUIDE-02: Badge de guia verificado */}
                {isApproved && (
                  <div className="perfil-id__badge">
                    <Badge tone="brand" icon={ShieldCheck} title="Guia verificado pela plataforma">
                      Guia verificado
                    </Badge>
                  </div>
                )}
              </div>
            </AvatarPicker>
          </div>

          {approvalAlert && (
            <Alert tone={approvalAlert.tone} title={approvalAlert.title} className="mb-8">
              {approvalAlert.text}
            </Alert>
          )}

          {isApproved && shareUrl && (
            <section className="perfil-section" style={{ marginBottom: 'var(--space-8)' }}>
              <div className="perfil-head">
                <h2 className="perfil-title">Seu link de divulgação</h2>
                <p className="perfil-desc">
                  Use este link no seu Instagram, WhatsApp e status. Assim a gente sabe quantas
                  pessoas você trouxe.
                </p>
              </div>
              <Input id="share-link" label="Link" type="text" value={shareUrl} readOnly />
              <Button type="button" onClick={copyShareUrl}>
                {linkCopied ? 'Link copiado!' : 'Copiar link'}
              </Button>
            </section>
          )}

          <form onSubmit={handleSave} className="perfil-form">
            <section className="perfil-section">
              <div className="perfil-head">
                <h2 className="perfil-title">Dados pessoais</h2>
                <p className="perfil-desc">
                  Para alterar o nome, acesse <Link href="/conta">Minha conta</Link>.
                </p>
              </div>

              <Input label="Nome" type="text" value={profile?.user?.name ?? ''} readOnly disabled />

              {profile?.user && 'cpf' in profile.user && profile.user.cpf && (
                <Input
                  label="CPF / CNPJ"
                  type="text"
                  value={String(profile.user.cpf)}
                  readOnly
                  disabled
                />
              )}
            </section>

            <section className="perfil-section">
              <div className="perfil-head">
                <h2 className="perfil-title">Sobre você</h2>
                <p className="perfil-desc">
                  Sua experiência, o que gosta de mostrar e por que guia.
                </p>
              </div>

              <Textarea
                id="bio"
                label="Bio"
                optional
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                rows={5}
                placeholder="Conte sua história como guia…"
              />
            </section>

            <section className="perfil-section">
              <div className="perfil-head">
                <h2 className="perfil-title">Especialidades e regiões</h2>
                <p className="perfil-desc">
                  Ajudam o turista a encontrar o guia certo para o passeio.
                </p>
              </div>

              <Input
                id="especialidades"
                label="Especialidades"
                optional
                type="text"
                value={especialidades}
                onChange={(e) => setEspecialidades(e.target.value)}
                placeholder="Ex.: arqueologia, trilha, fotografia"
                hint="Separe com vírgulas."
              />
              {especialidadesList.length > 0 && (
                <div className="perfil-tags" aria-label="Especialidades informadas">
                  {especialidadesList.map((item, i) => (
                    <Badge key={`${item}-${i}`}>{item}</Badge>
                  ))}
                </div>
              )}

              <Input
                id="regioes"
                label="Regiões atendidas"
                optional
                type="text"
                value={regioes}
                onChange={(e) => setRegioes(e.target.value)}
                placeholder="Ex.: Serra da Capivara, Piauí"
                hint="Separe com vírgulas."
              />
              {regioesList.length > 0 && (
                <div className="perfil-tags" aria-label="Regiões informadas">
                  {regioesList.map((item, i) => (
                    <Badge key={`${item}-${i}`} icon={MapPin}>
                      {item}
                    </Badge>
                  ))}
                </div>
              )}
            </section>

            {/* Portfólio de Fotos (GUIDE-04) */}
            <section className="perfil-section">
              <div className="perfil-head">
                <h2 className="perfil-title">Portfólio de fotos</h2>
                <p className="perfil-desc">Até 5 fotos dos seus passeios, com até 5MB cada.</p>
              </div>
              <PhotoUploadArea
                photos={portfolioPhotos}
                onAdd={handleUploadPhoto}
                onRemove={handleRemovePhoto}
                maxPhotos={5}
              />
            </section>

            {saveSuccess && <Alert tone="success">Perfil atualizado com sucesso.</Alert>}
            {saveError && (
              <Alert tone="danger" title="Não foi possível salvar">
                {saveError}
              </Alert>
            )}

            <div className="perfil-bar">
              <Button type="submit" loading={saving}>
                {saving ? 'Salvando…' : 'Salvar alterações'}
              </Button>
            </div>
          </form>
        </>
      )}

      {memberships && (memberships.destinations.length > 0 || memberships.packages.length > 0) && (
        <section className="perfil-section" style={{ marginTop: 'var(--space-10)' }}>
          <div className="perfil-head">
            <h2 className="perfil-title">Meus destinos e roteiros</h2>
          </div>
          <ListGroup>
            {memberships.destinations.map((d) => (
              <ListRow
                key={d.slug}
                href={`/destinos/${d.slug}`}
                title={d.title}
                trailing={<Badge tone="success">{membershipBadge('IN', null)}</Badge>}
              />
            ))}
            {memberships.packages.map((p) => (
              <div key={p.id} style={{ display: 'flex', alignItems: 'center' }}>
                <ListRow
                  className="flex-1"
                  href={
                    p.destinationSlug
                      ? `/destinos/${p.destinationSlug}/roteiros/${p.id}`
                      : `/${slug}/roteiros/${p.id}`
                  }
                  title={p.name}
                  trailing={
                    <Badge
                      tone={
                        p.state === 'REJECTED' ? 'danger' : p.state === 'IN' ? 'success' : 'warning'
                      }
                    >
                      {membershipBadge(p.state, p.rejectionReason)}
                    </Badge>
                  }
                />
                {p.state !== 'REJECTED' ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    loading={leavingId === p.id}
                    disabled={leavingId !== null}
                    onClick={() => leavePackage(p)}
                  >
                    {p.state === 'PENDING' ? 'Cancelar pedido' : 'Sair'}
                  </Button>
                ) : null}
              </div>
            ))}
          </ListGroup>
          {leaveError && <Alert tone="danger">{leaveError}</Alert>}
        </section>
      )}
    </div>
  )
}
