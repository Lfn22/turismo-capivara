import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ArrowRight } from 'lucide-react'
import DestinationHero, { DestinationTabs } from '@/src/components/ui/DestinationHero'
import DestinationHighlights from '@/src/components/ui/DestinationHighlights'
import StickyDestinationNav from '@/src/components/layout/StickyDestinationNav'
import DestinationMembershipButton from '@/src/components/membership/DestinationMembershipButton'
import PublicLayout from '@/src/components/layout/PublicLayout'
import { Button } from '@/src/components/ui/capi'
import PackageCard, { type PackageCardPackage } from '@/src/components/ui/PackageCard'
import PackageJoinButton from '@/src/components/membership/PackageJoinButton'
import PaginatedGrid from '@/src/components/ui/PaginatedGrid'
import { sortPhotosFirstOldest } from '@/src/lib/sort-packages'
import { LeadForm } from '@/src/components/leads/LeadForm'
import { TrackView } from '@/src/components/tracking/TrackView'
import { EM_BREVE } from '@/src/lib/em-breve'
import {
  DestinationEditControls,
  DestinationEditSection,
} from '@/src/components/edit-mode/DestinationEditControls'
import { MapWidgetClient, type MapMarker } from '@/src/components/ui/map'
import type { PartnerData } from '@/src/components/ui/MapWidgetClient'

// ── Helpers ───────────────────────────────────────────────────────────────────

const safePhotoUrl = (url: string) => (/^https?:\/\//.test(url) ? url : null)

// ── Data layer ────────────────────────────────────────────────────────────────

const API_URL = process.env.API_URL ?? 'http://localhost:3333'

interface Destination {
  id: string
  slug: string
  title: string
  subtitle: string | null
  description: string | null
  state: string
  lat: number | null
  lng: number | null
  highlights: string[]
  heroImageUrl: string | null
  heroImageBlurDataUrl: string | null
  photos: string[]
  tagline: string | null
}

async function fetchDestination(slug: string): Promise<Destination | null> {
  try {
    const res = await fetch(`${API_URL}/destinations/${slug}`, {
      next: { revalidate: 60 },
    })
    if (res.status === 404) return null
    if (!res.ok) return null
    return res.json()
  } catch {
    return null
  }
}

// TODO: fetchPartners — endpoint GET /destinations/:slug/tenants não existe na API ainda.
// A rota e os campos lat/lng no model Tenant precisam ser criados em fase futura.
// Por ora, partners é sempre [].
async function fetchPartners(_destinationSlug: string): Promise<PartnerData[]> {
  return []
}

// ── Static params (ISR) ───────────────────────────────────────────────────────

export async function generateStaticParams() {
  try {
    const res = await fetch(`${API_URL}/destinations`, {
      next: { revalidate: 60 },
    })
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
  const destination = await fetchDestination(slug)
  if (!destination) return { title: 'Destino não encontrado' }
  return {
    title: destination.title,
    description:
      destination.description ||
      `Explore ${destination.title} com guias certificados. ${destination.state}.`,
    openGraph: {
      title: destination.title,
      description: destination.subtitle ?? undefined,
      images: destination.heroImageUrl ? [destination.heroImageUrl] : [],
      locale: 'pt_BR',
    },
  }
}

// ── Page ──────────────────────────────────────────────────────────────────────

interface Props {
  params: Promise<{ 'destination-slug': string }>
}

export default async function DestinationPage({ params }: Props) {
  const { 'destination-slug': slug } = await params
  const destination = await fetchDestination(slug)
  if (!destination) notFound()

  const partners = destination.lat && destination.lng ? await fetchPartners(slug) : []

  // Sem guia no destino, o CTA convida guias a se cadastrar (na falha, mantém o CTA de guias)
  let hasGuides = true
  try {
    const guidesRes = await fetch(`${API_URL}/destinations/${slug}/guides`, {
      next: { revalidate: 60 },
    })
    if (guidesRes.ok) {
      const raw = await guidesRes.json()
      hasGuides = Array.isArray(raw) && raw.length > 0
    }
  } catch {
    /* graceful degradation */
  }

  // Fetch pacotes do destino
  let packages: (PackageCardPackage & {
    tenantSlug: string
    lat?: number | null
    lng?: number | null
    createdAt?: string
  })[] = []
  try {
    const pkgRes = await fetch(`${API_URL}/destinations/${slug}/packages`, {
      next: { revalidate: 60 },
    })
    if (pkgRes.ok) {
      const raw = await pkgRes.json()
      packages = Array.isArray(raw)
        ? raw.map((p: Record<string, unknown>) => ({
            tenantSlug: p.tenantSlug as string,
            id: p.id as string,
            name: p.name as string,
            durationMinutes: ((p.duration as number) ?? 0) * 60,
            difficulty: (p.difficulty ?? 'MODERATE') as PackageCardPackage['difficulty'],
            priceFrom: Math.round(Number(p.price ?? 0) * 100), // API em reais → card em centavos
            coverImageUrl: (p.coverPhotoUrl as string) ?? null,
            lat: p.lat as number | null,
            lng: p.lng as number | null,
            createdAt: p.createdAt as string | undefined,
            tags: [],
          }))
        : []
    }
  } catch {
    /* graceful degradation */
  }

  // Converter parceiros + pacotes em marcadores do mapa
  const mapMarkers: MapMarker[] = [
    ...partners.map((p): MapMarker => ({
      id: p.id,
      name: p.name,
      lat: p.lat,
      lng: p.lng,
      type: 'partner',
    })),
    ...packages
      .filter((p) => p.lat != null && p.lng != null)
      .map((p): MapMarker => ({
        id: p.id,
        name: p.name,
        lat: p.lat!,
        lng: p.lng!,
        type: 'package',
        price: p.priceFrom / 100, // mapa mostra em reais
        imageUrl: p.coverImageUrl,
        duration: p.durationMinutes
          ? `${Math.floor(p.durationMinutes / 60)}h${p.durationMinutes % 60 > 0 ? ` ${p.durationMinutes % 60}min` : ''}`
          : null,
        href: `/${p.tenantSlug}/roteiros/${p.id}`,
        badge: p.difficulty,
      })),
  ]

  const guidesHref = `/destinos/${slug}/roteiros`
  const highlights = destination.highlights ?? []
  const photos = destination.photos ?? []
  const hasMap = Boolean(destination.lat && destination.lng)

  // Texto descritivo: split em parágrafos (separa por \n\n ou usa como único §)
  const descriptionParagraphs = destination.description
    ? destination.description.split(/\n\n+/).filter(Boolean)
    : []

  return (
    <PublicLayout>
      <TrackView event="destination_viewed" properties={{ slug, name: destination.title }} />
      <style>{`
        .dest { background: var(--bg-page); }
        .dest__section { padding-block: var(--space-10); scroll-margin-top: var(--space-16); }
        @media (min-width: 768px) { .dest__section { padding-block: var(--space-16); } }
        .dest__section + .dest__section { border-top: 1px solid var(--border); }

        .dest__overline {
          margin-bottom: var(--space-2);
          font-size: 12px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase;
          color: var(--text-primary);
        }
        .dest__h2 {
          margin-bottom: var(--space-5);
          font-family: var(--font-display);
          font-size: clamp(28px, 4vw, 36px); font-weight: 700; line-height: 1.15; letter-spacing: -.015em;
          color: var(--text);
        }
        .dest__h2 em { font-style: italic; color: var(--text-primary); }

        .dest__about { display: grid; gap: var(--space-8); }
        @media (min-width: 1024px) { .dest__about { grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: var(--space-12); } }
        .dest__text p { font-size: 16px; line-height: 1.7; color: var(--text-secondary); }
        .dest__text p + p { margin-top: var(--space-4); }
        @media (min-width: 768px) { .dest__text p { font-size: 17px; } }
        .dest__aside {
          align-self: start;
          padding: var(--space-5);
          border: 1px solid var(--border); border-radius: var(--radius-lg);
          background: var(--surface);
        }
        .dest__aside-title { margin-bottom: var(--space-4); font-size: 16px; font-weight: 700; color: var(--text); }

        .dest__poi {
          position: relative; overflow: hidden;
          aspect-ratio: 4 / 5;
          border-radius: var(--radius-lg);
          background: var(--surface-brand);
        }
        .dest__poi-bg { position: absolute; inset: 0; background-size: cover; background-position: center; transition: transform .5s cubic-bezier(.16,1,.3,1); }
        .dest__poi:hover .dest__poi-bg { transform: scale(1.04); }
        .dest__poi-overlay {
          position: absolute; inset: auto 0 0 0;
          display: flex; align-items: flex-end;
          min-height: 50%;
          padding: var(--space-4);
          background: linear-gradient(to top, var(--scrim-photo), transparent);
        }
        .dest__poi-name {
          font-family: var(--font-display);
          font-size: 22px; font-weight: 700; line-height: 1.15;
          color: var(--text-on-brand);
        }

        .dest__cta {
          display: flex; flex-direction: column; align-items: flex-start; gap: var(--space-4);
          padding: var(--space-8) var(--space-6);
          border-radius: var(--radius-xl);
          background: var(--surface-brand);
          color: var(--text-on-brand);
        }
        @media (min-width: 768px) {
          .dest__cta { flex-direction: row; align-items: center; justify-content: space-between; padding: var(--space-10) var(--space-12); }
        }
        .dest__cta-title {
          font-family: var(--font-display);
          font-size: clamp(26px, 3.5vw, 34px); font-weight: 700; line-height: 1.15;
          color: var(--text-on-brand);
        }
        .dest__cta-sub { margin-top: var(--space-2); max-width: 52ch; font-size: 15px; line-height: 1.6; color: var(--text-on-brand-secondary); }
        .dest__cta-actions { display: flex; flex-wrap: wrap; gap: var(--space-3); flex: none; }

        @media (prefers-reduced-motion: reduce) {
          .dest__poi:hover .dest__poi-bg { transform: none; }
        }
      `}</style>

      {/* ── Nav sticky ─────────────────────────────────────────── */}
      <StickyDestinationNav destinationName={destination.title} destinationSlug={slug} />

      <main className="dest">
        <DestinationEditControls slug={slug}>
          {/* ── 1. Hero ──────────────────────────────────────────── */}
          <DestinationEditSection>
            <DestinationHero
              title={destination.title}
              subtitle={destination.subtitle}
              state={destination.state}
              heroImageUrl={destination.heroImageUrl}
              heroImageBlurDataUrl={destination.heroImageBlurDataUrl}
            />
          </DestinationEditSection>

          {/* ── 2. Abas sticky ───────────────────────────────────── */}
          <DestinationTabs slug={slug} active="sobre" showMap={hasMap} />

          {/* ── 3. Sobre ─────────────────────────────────────────── */}
          <DestinationEditSection>
            <section id="sobre" className="dest__section" aria-labelledby="sobre-heading">
              <div className="capi-container">
                <div className="dest__about">
                  <div>
                    <p className="dest__overline">Sobre o destino</p>
                    <h2 id="sobre-heading" className="dest__h2">
                      {destination.tagline ?? (
                        <>
                          Um lugar que <em>transforma</em> quem visita
                        </>
                      )}
                    </h2>
                    {descriptionParagraphs.length > 0 ? (
                      <div className="dest__text">
                        {descriptionParagraphs.map((para, i) => (
                          <p key={i}>{para}</p>
                        ))}
                      </div>
                    ) : (
                      <p className="text-fg-secondary">
                        Explore {destination.title} com guias certificados. {destination.state}.
                      </p>
                    )}
                  </div>

                  {highlights.length > 0 && (
                    <aside className="dest__aside" aria-label="Destaques">
                      <p className="dest__aside-title">
                        {highlights.length}{' '}
                        {highlights.length === 1 ? 'ponto de interesse' : 'pontos de interesse'}
                      </p>
                      <DestinationHighlights highlights={highlights} />
                    </aside>
                  )}
                </div>
              </div>
            </section>
          </DestinationEditSection>

          {/* ── 4. Roteiros disponíveis ────────────────────────── */}
          {packages.length > 0 && (
            <section className="dest__section" aria-labelledby="roteiros-heading">
              <div className="capi-container">
                <p className="dest__overline">Roteiros</p>
                <h2 id="roteiros-heading" className="dest__h2">
                  Roteiros disponíveis
                </h2>
                <PaginatedGrid className="capi-grid-cards">
                  {sortPhotosFirstOldest(
                    packages,
                    (p) => Boolean(p.coverImageUrl),
                    (p) => p.createdAt,
                  ).map((pkg) => (
                    <div key={pkg.id}>
                      <PackageCard package={pkg} href={`/${pkg.tenantSlug}/roteiros/${pkg.id}`} />
                      <PackageJoinButton packageId={pkg.id} />
                    </div>
                  ))}
                </PaginatedGrid>
                <div style={{ marginTop: 'var(--space-6)', textAlign: 'center' }}>
                  <Button href={guidesHref} variant="secondary" iconRight={ArrowRight}>
                    Ver todos os roteiros
                  </Button>
                </div>
              </div>
            </section>
          )}

          {/* ── 5. Pontos de interesse (fotos) ───────────────────── */}
          {highlights.length > 0 && (
            <DestinationEditSection>
              <section className="dest__section" aria-labelledby="poi-heading">
                <div className="capi-container">
                  <p className="dest__overline">O que explorar</p>
                  <h2 id="poi-heading" className="dest__h2">
                    Pontos de interesse
                  </h2>
                  <div className="capi-scroller">
                    {highlights.map((highlight, i) => {
                      const photo = photos[i] ? safePhotoUrl(photos[i]) : null
                      return (
                        <div key={highlight} className="dest__poi">
                          {photo ? (
                            <div
                              className="dest__poi-bg"
                              style={{ backgroundImage: `url(${photo})` }}
                              aria-hidden="true"
                            />
                          ) : null}
                          <div className="dest__poi-overlay">
                            <h3 className="dest__poi-name">{highlight}</h3>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </section>
            </DestinationEditSection>
          )}

          {/* ── 5. Mapa ──────────────────────────────────────────── */}
          {hasMap && (
            <section id="mapa" className="dest__section" aria-labelledby="mapa-heading">
              <div className="capi-container">
                <p className="dest__overline">Como chegar</p>
                <h2 id="mapa-heading" className="dest__h2">
                  Mapa
                </h2>
                <MapWidgetClient
                  lat={destination.lat as number}
                  lng={destination.lng as number}
                  markers={mapMarkers}
                  destinationName={destination.title}
                />
              </div>
            </section>
          )}

          {/* ── Quero ir — captura de lead ───────────────────────── */}
          <section id="quero-ir" className="dest__section" aria-labelledby="quero-ir-heading">
            <div className="capi-container">
              <h2 id="quero-ir-heading" className="dest__h2">
                Quer conhecer {destination.title}?
              </h2>
              <p
                className="dest__text"
                style={{ marginBottom: 'var(--space-5)', color: 'var(--text-secondary)' }}
              >
                Deixe seu contato e a gente te ajuda a montar a viagem com um guia de lá.
              </p>
              <LeadForm destinationSlug={slug} />
            </div>
          </section>

          {/* ── 6. CTA ────────────────────────────────────────── */}
          <section className="dest__section" aria-labelledby="cta-heading">
            <div className="capi-container">
              <div className="dest__cta">
                <div>
                  <h2 id="cta-heading" className="dest__cta-title">
                    Pronto para explorar {destination.title}?
                  </h2>
                  <p className="dest__cta-sub">
                    {hasGuides
                      ? `Conheça os guias certificados de ${destination.title} e reserve sua próxima aventura.`
                      : EM_BREVE
                        ? `É guia em ${destination.title}? Seja o primeiro a se cadastrar. Cadastro de guias e operadoras em breve — escreva para suportecapitur@gmail.com.`
                        : `É guia em ${destination.title}? Seja o primeiro a se cadastrar.`}
                  </p>
                </div>
                <div className="dest__cta-actions">
                  {hasGuides ? (
                    <Button href={`/destinos/${slug}/guias`} size="lg" iconRight={ArrowRight}>
                      Conhecer os guias
                    </Button>
                  ) : EM_BREVE ? (
                    <Button href="mailto:suportecapitur@gmail.com" size="lg">
                      Escrever para a CAPI
                    </Button>
                  ) : (
                    <Button href="/cadastro/guia" size="lg" iconRight={ArrowRight}>
                      Quero me cadastrar
                    </Button>
                  )}
                  {packages.length > 0 && (
                    <Button href={guidesHref} size="lg" variant="secondary">
                      Ver todos os roteiros
                    </Button>
                  )}
                  <DestinationMembershipButton destinationSlug={slug} />
                </div>
              </div>
            </div>
          </section>
        </DestinationEditControls>
      </main>
    </PublicLayout>
  )
}
