/**
 * Colunas que violaram a unicidade num erro P2002.
 * No Prisma 7 com @prisma/adapter-pg, meta.target não vem mais: os campos ficam em
 * meta.driverAdapterError.cause.constraint.fields (nomes de coluna, às vezes entre aspas).
 */
export function uniqueViolationFields(err: unknown): string[] {
  const meta = (err as { meta?: Record<string, any> } | null)?.meta
  const fields = meta?.target ?? meta?.driverAdapterError?.cause?.constraint?.fields
  if (!Array.isArray(fields)) return []
  return fields.map((f) => String(f).replace(/"/g, ''))
}
