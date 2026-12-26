export const categories = {
  movies: 'Movies', series: 'Web Series', list: 'My List', trending: 'Trending Now',
  search: 'Search', genre: 'Genres', recent: 'Recently Added', admin: 'Admin Panel',
}
export const typeName = (item) => item.type === 'series' ? 'Web Series' : 'Movie'
export const playable = item => !!(item.embed || item.episodes.length)
export const normalized = str => str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
export const byQuery = (titles, query) => titles.filter(item =>
  normalized([item.title, item.tmdb?.originalTitle, item.tmdb?.imdbId, item.year, ...item.genres,
    ...(item.tmdb?.creators || []), ...(item.tmdb?.cast || []).map(person=>person.name)]
    .join(' ')).includes(normalized(query)))
export function order(items, ids) {
  const rank = new Map(ids.map((id, index) => [id, index]))
  return [...items].sort((a, b) => (rank.get(a.id) ?? ids.length) - (rank.get(b.id) ?? ids.length))
}

export async function request(path, method = 'GET', body) {
  const response = await fetch('/api/' + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: JSON.stringify(body),
  })
  const data = await response.json()
  if (!response.ok) throw Object.assign(new Error(data.error || 'Request failed.'), {status: response.status})
  return data
}

export function loadList() {
  try {
    const saved = JSON.parse(localStorage.getItem('velora-list'))
    if (Array.isArray(saved)) return saved
  } catch { /* Storage may be unavailable in private browsing. */ }
  return []
}
