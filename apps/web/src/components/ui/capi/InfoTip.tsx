'use client'

import { Info } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

export type InfoTipProps = {
  /** Assunto do (i), lido como "Mais informações sobre {label}". */
  label: string
  children: ReactNode
}

/**
 * Botão (i) que abre, ao toque, um texto explicativo logo abaixo (não é tooltip de hover:
 * no celular não há hover). Fecha ao tocar de novo, com Esc ou tocando fora.
 * Usa `display: contents`: num contêiner flex com quebra, o texto ocupa a linha inteira.
 */
export function InfoTip({ label, children }: InfoTipProps) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const rootRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    function onPointer(e: PointerEvent) {
      const root = rootRef.current
      // display: contents não tem caixa própria: confere pelos filhos
      if (root && !Array.from(root.children).some((el) => el.contains(e.target as Node)))
        setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [open])

  return (
    <span ref={rootRef} className="capi-infotip">
      <button
        type="button"
        className="capi-infotip__btn"
        aria-label={`Mais informações sobre ${label}`}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <Info size={16} strokeWidth={2} aria-hidden="true" />
      </button>
      {open ? (
        <span id={panelId} role="note" className="capi-infotip__panel">
          {children}
        </span>
      ) : null}
    </span>
  )
}
