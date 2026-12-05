// Importa os roteiros da planilha do catálogo (aba "roteiros") para a operadora CAPI.
//
//   pnpm import:roteiros <arquivo.xlsx>            → só mostra o que faria (não grava nada)
//   pnpm import:roteiros <arquivo.xlsx> --aplicar  → grava
//
// O banco é o do DATABASE_URL do .env. Roteiros entram como rascunho (sem publishedAt), sem
// fotos e sem guia. Rodar de novo atualiza pelo nome dentro da operadora CAPI; publicação,
// fotos, guias e status nunca são mexidos.
import { readSheet } from 'read-excel-file/node'
import prisma from '../src/database'
import { parseCatalogo } from '../src/scripts/roteiros-catalogo'

const TENANT_SLUG = 'capi'
const TENANT_NAME = 'CAPI'

function hostDoBanco(): string {
  try {
    return new URL(process.env.DATABASE_URL ?? '').host || '(sem host)'
  } catch {
    return '(DATABASE_URL inválido)'
  }
}

async function main() {
  const arquivo = process.argv[2]
  const aplicar = process.argv.includes('--aplicar')
  if (!arquivo || arquivo.startsWith('--')) {
    console.error('Uso: pnpm import:roteiros <arquivo.xlsx> [--aplicar]')
    process.exit(1)
  }

  console.log(`Banco: ${hostDoBanco()}`)
  console.log(
    aplicar ? 'Modo: GRAVAR\n' : 'Modo: simulação (nada é gravado; use --aplicar para gravar)\n',
  )

  const linhas = await readSheet(arquivo, 'roteiros')
  const { roteiros, erros } = parseCatalogo(linhas)
  if (erros.length > 0) {
    console.error('Planilha com problemas — nada foi gravado:')
    for (const e of erros) console.error(`  ${e}`)
    process.exit(1)
  }

  const slugs = [...new Set(roteiros.map((r) => r.destinoSlug))]
  const destinos = await prisma.destination.findMany({
    where: { slug: { in: slugs } },
    select: { id: true, slug: true },
  })
  const destinoPorSlug = new Map(destinos.map((d) => [d.slug, d.id]))
  const faltando = slugs.filter((s) => !destinoPorSlug.has(s))
  if (faltando.length > 0) {
    console.error(
      `Destinos que não existem no banco: ${faltando.join(', ')}. Cadastre-os antes; nada foi gravado.`,
    )
    process.exit(1)
  }

  const tenant = await prisma.tenant.findUnique({ where: { slug: TENANT_SLUG } })
  console.log(
    tenant ? `Operadora ${TENANT_SLUG}: já existe` : `Operadora ${TENANT_SLUG}: será criada`,
  )

  const existentes = tenant
    ? await prisma.tourPackage.findMany({
        where: { tenantId: tenant.id },
        select: { id: true, name: true },
      })
    : []
  const idPorNome = new Map(existentes.map((p) => [p.name.toLowerCase(), p.id]))

  for (const r of roteiros) {
    const acao = idPorNome.has(r.name.toLowerCase()) ? 'atualizar' : 'criar'
    console.log(
      `  ${acao.padEnd(9)} ${r.codigo}  ${r.name}  (R$ ${r.price}, até ${r.capacity}, ${r.duration}h)`,
    )
  }

  if (!aplicar) {
    console.log(`\n${roteiros.length} roteiros lidos. Nada foi gravado.`)
    return
  }

  const resultado = await prisma.$transaction(
    async (tx) => {
      const capi =
        tenant ??
        (await tx.tenant.create({
          data: {
            slug: TENANT_SLUG,
            name: TENANT_NAME,
            type: 'AGENCIA',
            approvalStatus: 'APPROVED',
          },
        }))

      for (const destinationId of destinoPorSlug.values()) {
        await tx.tenantDestination.upsert({
          where: { tenantId_destinationId: { tenantId: capi.id, destinationId } },
          create: { tenantId: capi.id, destinationId },
          update: {},
        })
      }

      let criados = 0
      let atualizados = 0
      for (const r of roteiros) {
        const dados = {
          name: r.name,
          description: r.description,
          price: r.price,
          capacity: r.capacity,
          duration: r.duration,
          difficulty: r.difficulty,
          highlights: r.highlights,
          destinationId: destinoPorSlug.get(r.destinoSlug)!,
        }
        const id = idPorNome.get(r.name.toLowerCase())
        if (id) {
          await tx.tourPackage.update({ where: { id }, data: dados })
          atualizados++
        } else {
          await tx.tourPackage.create({ data: { ...dados, tenantId: capi.id } })
          criados++
        }
      }
      return { criados, atualizados }
      // Banco remoto: o padrão de 5 s não cobre dezenas de gravações
    },
    { maxWait: 10_000, timeout: 120_000 },
  )

  console.log(
    `\nGravado: ${resultado.criados} criados, ${resultado.atualizados} atualizados (rascunho).`,
  )
}

main()
  .catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
