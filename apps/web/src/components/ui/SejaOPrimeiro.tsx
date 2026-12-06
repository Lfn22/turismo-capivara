import { Users } from 'lucide-react'
import { Button, EmptyState } from '@/src/components/ui/capi'
import { EM_BREVE } from '@/src/lib/em-breve'

/** Lugar dos guias quando ainda não há nenhum: convida guias a se cadastrar. */
export default function SejaOPrimeiro() {
  return (
    <EmptyState
      icon={Users}
      title="Seja o primeiro a se cadastrar"
      description={
        EM_BREVE
          ? 'Cadastro de guias e operadoras em breve. Quer ser avisado? Escreva para suportecapitur@gmail.com.'
          : 'Ainda não há guias aqui. Cadastre-se e apareça para os turistas.'
      }
      action={
        EM_BREVE ? (
          <Button href="mailto:suportecapitur@gmail.com">Escrever para a CAPI</Button>
        ) : (
          <Button href="/cadastro/guia">Quero me cadastrar</Button>
        )
      }
    />
  )
}
