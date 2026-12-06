'use client'

import { Children, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button, IconButton } from '@/src/components/ui/capi'

interface PaginatedGridProps {
  children: ReactNode
  /** Classe do grid (ex.: capi-grid-cards). */
  className?: string
  id?: string
  /** Se informado, o grid vira role="region" com este aria-label. */
  label?: string
  pageSize?: number
}

/** Mostra os itens em páginas de `pageSize` com navegação ‹ 1 2 3 › abaixo do grid. */
export default function PaginatedGrid({
  children,
  className,
  id,
  label,
  pageSize = 4,
}: PaginatedGridProps) {
  const items = Children.toArray(children)
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize))
  const [page, setPage] = useState(1)
  const current = Math.min(page, totalPages)
  const topRef = useRef<HTMLDivElement>(null)

  function goTo(p: number) {
    setPage(p)
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const visible = items.slice((current - 1) * pageSize, current * pageSize)

  return (
    <div ref={topRef} style={{ scrollMarginTop: 'var(--space-16)' }}>
      <style>{`
        .pgrid__nav { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: var(--space-2); margin-top: var(--space-6); }
        .pgrid__nav .capi-btn { min-width: 44px; }
      `}</style>
      <div className={className} id={id} role={label ? 'region' : undefined} aria-label={label}>
        {visible}
      </div>
      {totalPages > 1 && (
        <nav className="pgrid__nav" aria-label="Paginação dos roteiros">
          <IconButton
            icon={ChevronLeft}
            label="Página anterior"
            variant="secondary"
            onClick={() => goTo(current - 1)}
            disabled={current === 1}
          />
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
            <Button
              key={p}
              size="sm"
              variant={p === current ? 'primary' : 'ghost'}
              aria-current={p === current ? 'page' : undefined}
              aria-label={`Página ${p}`}
              onClick={() => goTo(p)}
            >
              {p}
            </Button>
          ))}
          <IconButton
            icon={ChevronRight}
            label="Próxima página"
            variant="secondary"
            onClick={() => goTo(current + 1)}
            disabled={current === totalPages}
          />
        </nav>
      )}
    </div>
  )
}
