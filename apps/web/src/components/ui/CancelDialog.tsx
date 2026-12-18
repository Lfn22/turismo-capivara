'use client'
import { useCallback } from 'react'
import { Button, Modal } from '@/src/components/ui/capi'

interface CancelDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  loading?: boolean
  /** Reserva paga: percentual devolvido se o turista cancelar agora (política dos Termos). */
  refundPercent?: number | null
}

function description(refundPercent?: number | null) {
  const base = 'A vaga neste horário será liberada e esta ação não pode ser desfeita.'
  if (refundPercent == null) return base
  return refundPercent === 100
    ? `Você recebe o reembolso integral no PIX de origem. ${base}`
    : `Pela política de cancelamento, você recebe ${refundPercent}% do valor pago no PIX de origem. ${base}`
}

/** Confirmação de cancelamento: Modal do CAPI v2 (sheet no mobile), "Manter reserva" + "Sim, cancelar" (danger). */
export default function CancelDialog({
  open,
  onOpenChange,
  onConfirm,
  loading,
  refundPercent,
}: CancelDialogProps) {
  const handleClose = useCallback(() => {
    if (!loading) onOpenChange(false)
  }, [loading, onOpenChange])

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Cancelar esta reserva?"
      description={description(refundPercent)}
      footer={
        <>
          <Button variant="secondary" onClick={handleClose} disabled={loading}>
            Manter reserva
          </Button>
          <Button variant="danger" onClick={onConfirm} loading={loading}>
            {loading ? 'Cancelando…' : 'Sim, cancelar'}
          </Button>
        </>
      }
    />
  )
}
