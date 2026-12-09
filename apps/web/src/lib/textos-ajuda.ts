// Textos dos botões (i) e das dicas curtas, aprovados pelo dono em 09/12/2026
// (docs/superpowers/specs/2026-12-09-guias-participantes-design.md, seção 5.4).
// Regra: dica curta fica fixa abaixo do campo; o detalhe vai no (i). A mesma frase nunca nos dois.
import { GROUP_SIZE_PER_GUIDE } from './group-price'

const G = GROUP_SIZE_PER_GUIDE

export const AJUDA = {
  valorGrupo: {
    dica: `Valor único para o grupo de até ${G} pessoas.`,
    info: `Preço total do passeio para 1 guia e até ${G} pessoas — não é por pessoa. Grupo menor paga o mesmo valor.`,
  },
  guiaExtra: {
    dica: `Vazio = não atende grupos acima de ${G} pessoas.`,
    info: `Somado ao valor do grupo a cada ${G} pessoas a mais. Ex.: 12 pessoas = 2 guias = valor do grupo + 1 acréscimo. Em branco = o roteiro não aceita mais de ${G}.`,
  },
  // Para o turista (página do roteiro): sem a parte de preenchimento do formulário
  guiaExtraPublico: {
    info: `Somado ao valor do grupo a cada ${G} pessoas a mais. Ex.: 12 pessoas = 2 guias = valor do grupo + 1 acréscimo.`,
  },
  duracao: {
    info: 'Tempo do passeio em horas inteiras. Aparece para o turista e ocupa a sua agenda por esse tempo.',
  },
  tamanhoGrupo: {
    info: `Cada guia atende até ${G} pessoas. Escolha quantas pessoas você aceita neste horário; acima de ${G} você precisa de colegas da sua agência como guias extras.`,
  },
  inicio: {
    info: 'Hora em que o passeio começa. Sua agenda fica ocupada pela duração do roteiro mais o intervalo, então não dá para abrir outro horário em cima.',
  },
  legendaAgenda: {
    info: `"Até N pessoas" = guias × ${G}. "Reservado" mostra quantas pessoas já reservaram e quantos guias o grupo precisa. Lotado = sem vagas. Fechado = você fechou o horário.`,
  },
  precoPorGrupo: {
    info: `Valor por grupo de até ${G} pessoas, não por pessoa.`,
  },
  precoParticipar: {
    info: `Valor que o turista paga por grupo de até ${G} pessoas; o acréscimo é por guia extra. O preço é definido por quem criou o roteiro.`,
  },
  numeroPessoas: {
    info: `Conte todos que vão no passeio. Cada guia leva até ${G} pessoas; acima disso entra mais um guia e o acréscimo.`,
  },
  resumoReserva: {
    info: `O valor do grupo cobre até ${G} pessoas com 1 guia; cada guia extra soma o acréscimo mostrado.`,
  },
} as const
