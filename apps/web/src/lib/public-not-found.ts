// 404 de verdade nas páginas públicas de detalhe (destino, guia, roteiro).
// O layout raiz envolve as páginas em <Suspense> e várias rotas têm loading.tsx: a resposta começa
// a ser enviada (status 200) antes de a página chamar notFound(). A documentação do Next
// (loading.md, "Status Codes") recomenda checar a existência no proxy, antes do streaming.
// Usado no middleware.

type Check = { path: string; listId?: string }

/** Endpoint da API que diz se o recurso da página existe, ou null se a página não é de detalhe. */
export function existenceCheck(pathname: string): Check | null {
  const s = pathname.split('/').filter(Boolean)
  if (s[0] === 'destinos') {
    if (s.length === 2) return { path: `/destinations/${s[1]}` }
    if (s.length === 4 && s[2] === 'guias') return { path: `/destinations/${s[1]}/guides/${s[3]}` }
    // A página de roteiro do destino procura o id na lista de roteiros do destino
    if (s.length === 4 && s[2] === 'roteiros')
      return { path: `/destinations/${s[1]}/packages`, listId: s[3] }
    return null
  }
  if (s[0] === 'guias') return s.length === 2 ? { path: `/guides/${s[1]}` } : null
  // /super-admin/roteiros/novo é rota estática, não um roteiro de operadora
  if (s.length === 3 && s[0] !== 'super-admin') {
    if (s[1] === 'roteiros') return { path: `/tenants/${s[0]}/packages/${s[2]}` }
    if (s[1] === 'guias') return { path: `/tenants/${s[0]}/guides/${s[2]}` }
  }
  return null
}

/**
 * 'missing' só quando a API confirma que o recurso não existe (404, ou id fora da lista).
 * Erro de rede, timeout ou 5xx dá 'ok': a página trata sozinha, sem arriscar 404 numa página real.
 */
export async function checkPublicResource(
  pathname: string,
  apiUrl: string,
  fetchImpl: typeof fetch = fetch,
): Promise<'missing' | 'ok' | null> {
  const check = existenceCheck(pathname)
  if (!check) return null
  try {
    const res = await fetchImpl(`${apiUrl}${check.path}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(3000),
    })
    if (res.status === 404) return 'missing'
    if (!res.ok || !check.listId) return 'ok'
    const list = await res.json()
    if (!Array.isArray(list)) return 'ok'
    return list.some((p: { id?: string }) => p?.id === check.listId) ? 'ok' : 'missing'
  } catch {
    return 'ok'
  }
}
