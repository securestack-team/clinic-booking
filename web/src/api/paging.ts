// Collecte bornée d'une liste paginée par l'API (GET /api/appointments, #87).
// L'API renvoie au plus 100 éléments par page et limite le compte à 60 requêtes par minute :
// on lit des pages pleines jusqu'à une page incomplète, sans jamais dépasser MAX_PAGES requêtes.

export const PAGE_SIZE = 100
export const MAX_PAGES = 10

export interface Collected<T> {
  items: T[]
  // true si la limite de pages est atteinte : il peut rester des éléments non chargés.
  truncated: boolean
}

export async function collectPages<T>(
  fetchPage: (page: number, pageSize: number) => Promise<T[]>,
  pageSize: number = PAGE_SIZE,
  maxPages: number = MAX_PAGES,
): Promise<Collected<T>> {
  const items: T[] = []
  for (let page = 1; page <= maxPages; page++) {
    const batch = await fetchPage(page, pageSize)
    items.push(...batch)
    if (batch.length < pageSize) return { items, truncated: false }
  }
  return { items, truncated: true }
}
