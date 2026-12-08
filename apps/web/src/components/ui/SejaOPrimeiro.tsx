import { Users } from 'lucide-react'
import { Button, EmptyState } from '@/src/components/ui/capi'

/** Lugar dos guias quando ainda não há nenhum: convida guias a se cadastrar. */
export default function SejaOPrimeiro() {
  return (
    <EmptyState
      icon={Users}
      title="Seja o primeiro a se cadastrar"
      description="Ainda não há guias aqui. Cadastre-se e apareça para os turistas."
      action={<Button href="/cadastro/guia">Quero me cadastrar</Button>}
    />
  )
}
