import type { Metadata } from 'next'
import { Route } from 'lucide-react'
import PublicLayout from '@/src/components/layout/PublicLayout'
import { DestinationSubheader, DestinationTabs } from '@/src/components/ui/DestinationHero'
import { Button, EmptyState } from '@/src/components/ui/capi'
import { PackageListEdit } from '@/src/components/edit-mode/PackageEditControls'
import PackageCard, { PackageCardPackage } from '@/src/components/ui/PackageCard'
import PackageJoinButton from '@/src/components/membership/PackageJoinButton'
import PaginatedGrid from '@/src/components/ui/PaginatedGrid'
import { sortPhotosFirstOldest } from '@/src/lib/sort-packages'

// ── Data layer ────────────────────────────────────────────────────────────────

const API_URL = process.env.API_URL ?? 'http://localhost:3333'

interface ApiPackage {
  id: string
  name: string
  description: string
  duration: number // horas (cadastro do painel)
  price?: number // decimal, e.g. 120.00; ausente antes do lançamento
  difficulty: 'EASY' | 'MODERATE' | 'HARD'
  durationMinHours: number | null
  durationMaxHours: number | null
  coverPhotoUrl: string | null
  tenantSlug: string
  createdAt?: string
}

interface DestinationPackages {
  destinationTitle: string
  packages: Array<PackageCardPackage & { tenantSlug: string }>
}

async function fetchDestinationPackages(slug: string): Promise<DestinationPackages> {
  try {
    const [destRes, packagesRes] = await Promise.all([
      fetch(`${API_URL}/destinations/${slug}`, { next: { revalidate: 60 } }),
      fetch(`${API_URL}/destinations/${slug}/packages`, { next: { revalidate: 60 } }),
    ])
    const destination = destRes.ok ? await destRes.json() : null
    const raw: ApiPackage[] = packagesRes.ok ? await packagesRes.json() : []
    const packages = Array.isArray(raw)
      ? sortPhotosFirstOldest(
          raw,
          (p) => Boolean(p.coverPhotoUrl),
          (p) => p.createdAt,
        ).map((p): PackageCardPackage & { tenantSlug: string } => ({
          tenantSlug: p.tenantSlug,
          id: p.id,
          name: p.name,
          durationMinutes: (p.duration ?? 0) * 60, // horas → minutos
          priceFrom: p.price == null ? undefined : Math.round(p.price * 100), // decimal → cents
          difficulty: p.difficulty,
          coverImageUrl: p.coverPhotoUrl ?? null,
          coverImageBlurDataUrl: null,
          tags: [],
        }))
      : []
    return {
      destinationTitle: destination?.title ?? slug,
      packages,
    }
  } catch {
    return { destinationTitle: slug, packages: [] }
  }
}

// ── Static params (ISR) ───────────────────────────────────────────────────────

export const revalidate = 3600

export async function generateStaticParams() {
  try {
    const res = await fetch(`${API_URL}/destinations`, { next: { revalidate: 3600 } })
    if (!res.ok) return []
    const body = await res.json()
    const destinations: { slug: string }[] = Array.isArray(body)
      ? body
      : Array.isArray(body?.data)
        ? body.data
        : []
    return destinations.map((d) => ({ 'destination-slug': d.slug }))
  } catch {
    return []
  }
}

// ── Metadata ──────────────────────────────────────────────────────────────────

export async function generateMetadata({
  params,
}: {
  params: Promise<{ 'destination-slug': string }>
}): Promise<Metadata> {
  const { 'destination-slug': slug } = await params
  const { destinationTitle } = await fetchDestinationPackages(slug)
  return {
    title: 'Roteiros',
    description: `Roteiros disponíveis em ${destinationTitle}. Compare duração, dificuldade e preços.`,
  }
}

// ── Page ──────────────────────────────────────────────────────────────────────

interface Props {
  params: Promise<{ 'destination-slug': string }>
}

export default async function DestinationRoteirosPage({ params }: Props) {
  const { 'destination-slug': slug } = await params
  const { destinationTitle, packages } = await fetchDestinationPackages(slug)

  return (
    <PublicLayout>
      <style>{`
        .droteiros { min-height: 100dvh; background: var(--bg-page); }
        .droteiros__body { padding-block: var(--space-6) var(--space-16); }
        .droteiros__count {
          margin-bottom: var(--space-5);
          font-size: 14px; font-weight: 500; color: var(--text-secondary);
          font-variant-numeric: tabular-nums;
        }
        .droteiros__count strong { color: var(--text); font-weight: 700; }
      `}</style>

      <div className="droteiros">
        <DestinationSubheader
          backHref={`/destinos/${slug}`}
          backLabel={destinationTitle}
          overline="Roteiros disponíveis"
          title="Escolha sua aventura"
          lead={`Roteiros com guias certificados em ${destinationTitle}.`}
        />

        <DestinationTabs slug={slug} active="roteiros" />

        <main className="capi-container droteiros__body">
          <PackageListEdit destinationSlug={slug}>
            {packages.length > 0 ? (
              <>
                <p className="droteiros__count">
                  <strong>{packages.length}</strong>{' '}
                  {packages.length === 1 ? 'roteiro disponível' : 'roteiros disponíveis'}
                </p>
                <PaginatedGrid className="capi-grid-cards" id="roteiros">
                  {packages.map((pkg) => (
                    <div key={pkg.id}>
                      <PackageCard package={pkg} href={`/${pkg.tenantSlug}/roteiros/${pkg.id}`} />
                      <PackageJoinButton packageId={pkg.id} />
                    </div>
                  ))}
                </PaginatedGrid>
              </>
            ) : (
              <EmptyState
                icon={Route}
                title={`Nenhum roteiro cadastrado em ${destinationTitle} ainda`}
                description="Em breve novos roteiros estarão disponíveis neste destino. Enquanto isso, conheça os guias da região."
                action={
                  <Button href={`/destinos/${slug}/guias`} variant="secondary">
                    Conhecer os guias
                  </Button>
                }
              />
            )}
          </PackageListEdit>
        </main>
      </div>
    </PublicLayout>
  )
}
