/**
 * Ordem de exibição dos roteiros: com foto primeiro e, dentro de cada grupo,
 * do mais antigo para o mais novo. Sem data, o roteiro vai para o fim do grupo.
 */
export function sortPhotosFirstOldest<T>(
  items: T[],
  hasPhoto: (item: T) => boolean,
  createdAt: (item: T) => string | null | undefined,
): T[] {
  const time = (item: T) => {
    const t = Date.parse(createdAt(item) ?? '')
    return Number.isNaN(t) ? Infinity : t
  }
  return [...items].sort((a, b) => Number(hasPhoto(b)) - Number(hasPhoto(a)) || time(a) - time(b))
}
