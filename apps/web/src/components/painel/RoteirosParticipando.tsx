import { CalendarDays } from 'lucide-react'
import { Button, Media } from '@/src/components/ui/capi'

export type RoteiroParticipando = {
  id: string
  name: string
  photo: string | null
  tenantName: string
  destinationTitle: string | null
}

/** Roteiros de outros donos em que o guia foi aceito: ele abre os próprios horários na Agenda. */
export default function RoteirosParticipando({
  slug,
  packages,
}: {
  slug: string
  packages: RoteiroParticipando[]
}) {
  if (packages.length === 0) return null
  return (
    <section aria-labelledby="participando-title" className="mt-10 flex flex-col gap-4">
      <div>
        <h2 id="participando-title" className="m-0 text-xl font-semibold text-fg">
          Roteiros em que você participa
        </h2>
        <p className="m-0 mt-1 text-fg-secondary">
          Roteiros de outras agências e guias em que você foi aceito. Os horários que você abrir
          neles são seus.
        </p>
      </div>
      <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
        {packages.map((pkg) => (
          <li key={pkg.id} className="flex gap-3 rounded-2xl border border-line bg-surface p-4">
            <div className="w-14 flex-none">
              <Media
                src={pkg.photo ?? undefined}
                alt=""
                ratio="1 / 1"
                sizes="56px"
                placeholder="mountain"
              />
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div>
                <p className="m-0 font-semibold text-fg">{pkg.name}</p>
                <p className="m-0 text-sm text-fg-secondary">
                  {[pkg.tenantName, pkg.destinationTitle].filter(Boolean).join(' · ')}
                </p>
              </div>
              <div>
                <Button
                  href={`/${slug}/painel/disponibilidade`}
                  variant="secondary"
                  size="sm"
                  iconLeft={CalendarDays}
                >
                  Abrir horários
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
