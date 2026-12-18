import { z } from 'zod'
import { isValidCPF } from '../../shared/utils/cpf'

export const selfServiceBodySchema = z.object({
  email: z.string().email({ message: 'Email inválido' }),
  code: z.string().length(6, { message: 'Código deve ter 6 caracteres' }),
})

export type SelfServiceBody = z.infer<typeof selfServiceBodySchema>

// Link do e-mail envia { token }; a tela "Minha reserva" envia { email, code }
export const cancelSelfBodySchema = z.union(
  [z.object({ token: z.string().min(1) }), selfServiceBodySchema],
  { message: 'Informe o token de cancelamento ou e-mail e código da reserva' },
)

export type CancelSelfBody = z.infer<typeof cancelSelfBodySchema>

// CPF só é exigido pelo Mercado Pago; no PIX fixo é opcional (checado na rota)
export const repayBodySchema = selfServiceBodySchema.extend({
  cpf: z
    .string()
    .regex(/^\d{11}$/, { message: 'CPF deve conter 11 dígitos numéricos' })
    .refine(isValidCPF, { message: 'CPF inválido' })
    .optional(),
})

export type RepayBody = z.infer<typeof repayBodySchema>
