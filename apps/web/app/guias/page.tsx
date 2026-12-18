import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import PublicLayout from '@/src/components/layout/PublicLayout'
import { AccountMenu } from '@/src/components/layout/AccountMenu'
import { PageHeader, TopNav } from '@/src/components/ui/capi'
import GuideCard, { GuideCardGuide } from '@/src/components/ui/GuideCard'
import SejaOPrimeiro from '@/src/components/ui/SejaOPrimeiro'

// ── Data layer ────────────────────────────────────────────────────────────────

const API_URL = process.env.API_URL ?? 'http://localhost:3333'

interface GuideSummary {
  id: string
  name: string
  photoUrl: string | null
  specialties: string[]
}

async function fetchGuides(): Promise<GuideCardGuide[]> {
  try {
    const res = await fetch(`${API_URL}/guides`, { next: { revalidate: 60 } })
    if (!res.ok) return []
    const body = await res.json()
    if (!Array.isArray(body)) return []
    // O endpoint não traz a contagem de roteiros (mesmo tratamento da home)
    return (body as GuideSummary[]).map((g) => ({
      id: g.id,
      name: g.name,
      photoUrl: g.photoUrl,
      specialties: g.specialties,
      packageCount: 0,
    }))
  } catch {
    return [] // rede inacessível
  }
}

// ── Metadata ──────────────────────────────────────────────────────────────────

export const metadata: Metadata = {
  title: 'Guias',
  description:
    'Conheça os guias certificados da plataforma. Compare especialidades e encontre quem vai te guiar.',
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default async function GuiasPage() {
  const guides = await fetchGuides()

  return (
    <PublicLayout>
      <style>{`
        .guias { min-height: 100dvh; background: var(--bg-page); }
        .guias__navlogo img { height: 36px; width: auto; display: block; }
        .guias__body { padding-block: var(--space-6) var(--space-16); }
        .guias__count {
          margin-bottom: var(--space-5);
          font-size: 14px; font-weight: 500; color: var(--text-secondary);
          font-variant-numeric: tabular-nums;
        }
        .guias__count strong { color: var(--text); font-weight: 700; }
        .guias__grid {
          display: grid;
          gap: var(--space-4);
          grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr));
        }
      `}</style>

      <div className="guias">
        <TopNav
          links={[
            { href: '/destinos', label: 'Destinos' },
            { href: '/explorar', label: 'Explorar' },
          ]}
          logo={
            <Link
              href="/"
              aria-label="CAPI — página inicial"
              className="guias__navlogo inline-flex items-center"
              style={{ minHeight: 'var(--touch-target)' }}
            >
              <Image src="/images/logo.png" alt="CAPI" width={40} height={36} priority />
            </Link>
          }
          actions={<AccountMenu />}
        />

        <main className="capi-container guias__body">
          <PageHeader
            eyebrow="Guias certificados"
            title="Escolha quem vai te guiar"
            description="Conheça os guias da plataforma e compare especialidades."
          />

          {guides.length > 0 ? (
            <>
              <p className="guias__count">
                <strong>{guides.length}</strong>{' '}
                {guides.length === 1 ? 'guia disponível' : 'guias disponíveis'}
              </p>
              <div className="guias__grid">
                {guides.map((guide) => (
                  <GuideCard key={guide.id} guide={guide} href={`/guias/${guide.id}`} />
                ))}
              </div>
            </>
          ) : (
            <SejaOPrimeiro />
          )}
        </main>
      </div>
    </PublicLayout>
  )
}
