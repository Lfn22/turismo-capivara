'use client'

import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from 'react'
import {
  isPreLancamento,
  parseLancamento,
  textoDatas,
  textoValores,
  type EstadoLancamento,
} from '@/src/lib/lancamento'

type Valor = { iso: string | null; preLancamentoInicial?: boolean }

const LancamentoContext = createContext<Valor>({ iso: null })

const semAssinatura = () => () => {}

/**
 * `preLancamentoInicial` é o valor calculado no servidor ao renderizar o HTML. Ele é usado
 * na hidratação (evita mismatch em páginas em cache) e, depois, o relógio do navegador assume.
 */
export function LancamentoProvider({
  iso,
  preLancamentoInicial,
  children,
}: {
  iso: string | null
  preLancamentoInicial?: boolean
  children: ReactNode
}) {
  const valor = useMemo(() => ({ iso, preLancamentoInicial }), [iso, preLancamentoInicial])
  return <LancamentoContext.Provider value={valor}>{children}</LancamentoContext.Provider>
}

/** Hidrata com o valor do servidor; depois de montado, compara com o relógio do navegador. */
export function useLancamento(): EstadoLancamento {
  const { iso, preLancamentoInicial } = useContext(LancamentoContext)
  const lancamento = useMemo(() => parseLancamento(iso), [iso])
  // O relógio é lido só dentro dos snapshots (fora da renderização): booleano, então estável
  const preLancamento = useSyncExternalStore(
    semAssinatura,
    () => isPreLancamento(lancamento),
    () => preLancamentoInicial ?? isPreLancamento(lancamento),
  )
  return {
    preLancamento,
    textoValores: lancamento ? textoValores(lancamento) : null,
    textoDatas: lancamento ? textoDatas(lancamento) : null,
  }
}
