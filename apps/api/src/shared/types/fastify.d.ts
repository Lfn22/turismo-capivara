import '@fastify/jwt'
import 'fastify'

declare module 'fastify' {
  interface FastifyContextConfig {
    /**
     * Deixa o guia (CONDUTOR) de outro tenant passar pela barreira de tenant do authenticate.
     * Só em rotas que fazem a própria checagem de acesso (horários de roteiro em que ele participa).
     */
    allowCrossTenantGuide?: boolean
  }
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: {
      sub: string
      tenantId: string
      role: string
      name: string
      approvalStatus?: string
    }
    user: {
      sub: string
      tenantId: string
      role: string
      name: string
      approvalStatus?: string
    }
  }
}
