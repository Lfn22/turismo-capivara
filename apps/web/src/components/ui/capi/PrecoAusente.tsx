'use client'

import { useLancamento } from '@/src/components/providers/LancamentoProvider'

/** Preço omitido pela API antes do lançamento: mostra "Valores a partir de dd/MM" (nada se não houver data). */
export default function PrecoAusente() {
  const { textoValores } = useLancamento()
  return textoValores ? <>{textoValores}</> : null
}
