// Server-only TMDB v3 client. Only explicitly mapped metadata reaches the browser.
const genreNames = {
  28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime',
  99: 'Documentary', 18: 'Drama', 10751: 'Family', 14: 'Fantasy', 36: 'History',
  27: 'Horror', 10402: 'Music', 9648: 'Mystery', 10749: 'Romance', 878: 'Sci-Fi',
  10770: 'TV Movie', 53: 'Thriller', 10752: 'War', 37: 'Western',
  10759: 'Action & Adventure', 10762: 'Kids', 10763: 'News', 10764: 'Reality',
  10765: 'Sci-Fi & Fantasy', 10766: 'Soap', 10767: 'Talk', 10768: 'War & Politics',
}
const languages = new Intl.DisplayNames('en', { type: 'language', fallback: 'none' })
const regions = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' })
const maxSeasons = 40
const maxEpisodes = 1000
const array = value => Array.isArray(value) ? value.filter(Boolean) : []
const string = (value, limit = 200) => typeof value === 'string' ? value.trim().slice(0, limit) : ''
const names = values => [...new Set(values.map(v => string(v)).filter(Boolean))].slice(0, 12)
const positive = n => Number.isSafeInteger(n) && n > 0
const date = value => /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : ''
const imdb = value => typeof value === 'string' && /^tt\d{7,10}$/.test(value) ? value : ''
const image = (path, size) => typeof path === 'string' && /^\/[\w-]+\.(?:jpg|jpeg|png|webp)$/i.test(path)
  ? 'https://image.tmdb.org/t/p/w' + size + path : ''

function error(status, message) {
  return Object.assign(new Error(message), { status })
}

function endpoint(type) {
  if (type === 'movie') return 'movie'
  if (type === 'series') return 'tv'
  throw error(400, 'Choose Movie or Web Series.')
}

function number(value, label, max = 2147483647) {
  const n = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value
  if (!positive(n) || n > max) throw error(400, 'Invalid ' + label + '.')
  return n
}

function runtime(minutes) {
  if (!positive(minutes)) return ''
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return [hours && hours + 'h', rest && rest + 'm'].filter(Boolean).join(' ')
}

function trailer(videos) {
  const choices = array(videos?.results).filter(v =>
    v.site === 'YouTube' && v.type === 'Trailer' && /^[\w-]{11}$/.test(v.key))
  const video = choices.find(v => v.official) || choices[0]
  return video ? 'https://www.youtube.com/embed/' + video.key : ''
}

function seasonsOf(item) {
  return array(item.seasons)
    .filter(s => positive(s.season_number) && !s.adult)
    .sort((a, b) => a.season_number - b.season_number)
    .slice(0, maxSeasons)
    .map(s => ({
      season: s.season_number, title: string(s.name) || 'Season ' + s.season_number,
      episodeCount: positive(s.episode_count) ? s.episode_count : 0,
      airDate: date(s.air_date), poster: image(s.poster_path, 342),
      description: string(s.overview, 1000), episodes: [],
    }))
}

function episodesOf(data, season) {
  return array(data.episodes)
    .filter(ep => positive(ep.episode_number) && !ep.adult &&
      (ep.season_number == null || ep.season_number === season))
    .sort((a, b) => a.episode_number - b.episode_number)
    .slice(0, maxEpisodes)
    .map(ep => ({
      season, episode: ep.episode_number, title: string(ep.name) || 'Episode ' + ep.episode_number,
      description: string(ep.overview, 500), airDate: date(ep.air_date),
      duration: runtime(ep.runtime), still: image(ep.still_path, 300),
    }))
}

function titleOf(item, type) {
  const tv = type === 'series'
  const title = string(tv ? item.name : item.title)
  const releaseDate = date(tv ? item.first_air_date : item.release_date)
  const seasons = tv ? seasonsOf(item) : []
  const count = positive(item.number_of_seasons) ? item.number_of_seasons : seasons.length
  const duration = tv ? (count ? count + (count === 1 ? ' Season' : ' Seasons') : '') : runtime(item.runtime)
  const genres = Array.isArray(item.genres)
    ? item.genres.map(g => string(g?.name, 60).replace('Science Fiction', 'Sci-Fi'))
    : array(item.genre_ids).filter(positive).map(id => genreNames[id])
  const creators = tv ? array(item.created_by) : array(item.credits?.crew).filter(p => p.job === 'Director')
  const countries = array(item.production_countries).map(c => c.name)
  const code = string(item.original_language)
  const language = /^[a-z]{2,3}$/.test(code) ? languages.of(code) : ''
  const spoken = array(item.spoken_languages).find(l => l.iso_639_1 === code)

  return {
    title, type, year: Number(releaseDate.slice(0, 4)), duration, genres: names(genres),
    rating: Number.isFinite(item.vote_average) ? Math.min(10, Math.max(0, Math.round(item.vote_average * 10) / 10)) : 0,
    description: string(item.overview, 8000), poster: image(item.poster_path, 500),
    backdrop: image(item.backdrop_path, 1280), trailer: trailer(item.videos),
    embed: '', episodes: [], featured: false,
    tmdb: {
      id: item.id, imdbId: imdb(item.imdb_id) || imdb(item.external_ids?.imdb_id),
      originalTitle: string(tv ? item.original_name : item.original_title) || title,
      tagline: string(item.tagline, 500), releaseDate, status: string(item.status),
      language: language || string(spoken?.english_name),
      countries: names(countries.length ? countries : array(item.origin_country)
        .filter(c => /^[A-Z]{2}$/.test(c)).map(c => regions.of(c))),
      voteCount: positive(item.vote_count) ? item.vote_count : 0,
      cast: array(item.aggregate_credits?.cast ?? item.credits?.cast).filter(p => !p.adult && string(p.name)).slice(0, 12)
        .map(p => ({ name: string(p.name), character: string(p.character || p.roles?.[0]?.character), photo: image(p.profile_path, 185) })),
      creators: names(creators.filter(p => !p.adult).map(p => p.name)),
      seasons,
    },
  }
}

function pageOf(data, type, page) {
  if (!Array.isArray(data.results)) throw error(502, 'Invalid TMDB response.')
  const results = []
  for (const item of array(data.results)) {
    if (item.adult || !positive(item.id)) continue
    const kind = type === 'all' ? item.media_type : endpoint(type)
    if (kind !== 'movie' && kind !== 'tv') continue
    const title = titleOf(item, kind === 'movie' ? 'movie' : 'series')
    if (title.title) results.push(title)
    if (results.length === 20) break
  }
  return {
    results, page, totalPages: positive(data.total_pages) ? Math.min(data.total_pages, 500) : 0,
    totalResults: positive(data.total_results) ? data.total_results : results.length,
  }
}

export function createTMDB({ apiKey = process.env.TMDB_API_KEY, fetchImpl = fetch } = {}) {
  const token = string(apiKey, 4096).replace(/^Bearer\s+/i, '')
  const cache = new Map()
  const pending = new Map()
  const queue = []
  let active = 0

  // Transfer the connection slot directly to the next queued request.
  async function scheduled(task) {
    if (active < 4) active++
    else {
      if (queue.length >= 160) throw error(503, 'TMDB is busy. Try again shortly.')
      await new Promise(resolve => queue.push(resolve))
    }
    try {
      return await task()
    } finally {
      if (queue.length) queue.shift()()
      else active--
    }
  }

  async function download(key) {
    // TMDB requires a private query parameter for legacy v3 keys. Read tokens use a header.
    const url = new URL('https://api.themoviedb.org/3/' + key)
    const headers = { Accept: 'application/json' }
    if (/^[a-f\d]{32}$/i.test(token)) url.searchParams.set('api_key', token)
    else headers.Authorization = 'Bearer ' + token
    const signal = AbortSignal.timeout(12000)
    let response, data
    try {
      response = await fetchImpl(url.href, { headers, signal, redirect: 'error' })
      if (response.ok) data = await response.json()
      else await response.body?.cancel?.()
    } catch {
      // Fetch errors can contain sensitive request URLs. Never relay the original error.
      if (signal.aborted) throw error(504, 'TMDB timed out. Try again.')
      throw error(502, 'Could not load TMDB metadata. Try again.')
    }
    if (response.status === 404) throw error(404, 'Title not found on TMDB.')
    if (response.status === 429) throw error(429, 'TMDB request limit reached. Try again shortly.')
    if ([401, 403].includes(response.status)) throw error(503, 'TMDB access was denied. Check the server configuration.')
    if (!response.ok || !data || typeof data !== 'object' || Array.isArray(data) || data.success === false) {
      throw error(502, 'Invalid TMDB response.')
    }
    return data
  }

  function get(path, params = {}) {
    if (!token) throw error(503, 'TMDB is not configured on this server.')
    const key = path + '?' + new URLSearchParams({ language: 'en-US', ...params })
    const hit = cache.get(key)
    if (hit && hit.until > Date.now()) return hit.data
    if (!pending.has(key)) {
      const request = scheduled(() => download(key)).then(data => {
        cache.delete(key)
        if (cache.size >= 100) cache.delete(cache.keys().next().value)
        cache.set(key, { data, until: Date.now() + 10 * 60 * 1000 })
        return data
      }).finally(() => pending.delete(key))
      pending.set(key, request)
    }
    return pending.get(key)
  }

  async function find(imdbId, type) {
    const kind = endpoint(type)
    if (!imdb(imdbId)) throw error(400, 'Invalid IMDb ID.')
    try {
      const data = await get('find/' + imdbId, { external_source: 'imdb_id' })
      return array(data[kind + '_results']).find(item => !item.adult && positive(item.id))?.id ?? null
    } catch (err) {
      if (err.status === 404) return null
      throw err
    }
  }

  async function search(query, type = 'all', page = 1) {
    const path = 'search/' + (type === 'all' ? 'multi' : endpoint(type))
    if (typeof query !== 'string' || !query.trim() || query.length > 200) throw error(400, 'Enter a title up to 200 characters.')
    page = number(page, 'page', 500)
    return pageOf(await get(path, { query: query.trim(), page, include_adult: false }), type, page)
  }

  async function browse(type, page = 1, category = 'popular') {
    const kind = endpoint(type)
    page = number(page, 'page', 500)
    if (!['popular', 'top_rated', 'trending'].includes(category)) throw error(400, 'Invalid category.')
    const path = category === 'trending' ? 'trending/' + kind + '/week' : kind + '/' + category
    return pageOf(await get(path, { page }), type, page)
  }

  async function details(type, id, { episodes = false } = {}) {
    const path = endpoint(type) + '/' + number(id, 'TMDB ID')
    const item = await get(path, { append_to_response: type === 'series'
      ? 'videos,aggregate_credits,external_ids'
      : 'videos,credits,external_ids' })
    if (item.adult) throw error(404, 'Title not found on TMDB.')
    const title = titleOf(item, type)
    if (item.id !== Number(id) || !title.title) throw error(502, 'Invalid TMDB response.')
    if (episodes && type === 'series') {
      let count = 0
      await Promise.all(title.tmdb.seasons.map(async season => {
        if (count >= maxEpisodes) return
        count += season.episodeCount
        try {
          const data = await get(path + '/season/' + season.season)
          season.episodes = episodesOf(data, season.season)
          if (!season.episodeCount) season.episodeCount = season.episodes.length
        } catch (err) {
          // Announced seasons can appear before their episode listing is published.
          if (err.status !== 404) throw err
        }
      }))
      let remaining = maxEpisodes
      for (const season of title.tmdb.seasons) {
        season.episodes = season.episodes.slice(0, remaining)
        remaining -= season.episodes.length
      }
    }
    return title
  }

  return { configured: Boolean(token), find, search, browse, details }
}
