import test from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { createTMDB } from './tmdb.mjs'

// The injected transport never touches the network or reads a real credential.
function fixture(handler, apiKey = 'test.read.token') {
  const calls = []
  const client = createTMDB({
    apiKey,
    async fetchImpl(input, init) {
      const url = new URL(input)
      assert.equal(url.origin, 'https://api.themoviedb.org')
      assert.equal(init.redirect, 'error')
      assert.ok(init.signal instanceof AbortSignal)
      calls.push(url.pathname)
      const result = await handler(url, init)
      return result instanceof Response ? result : Response.json(result)
    },
  })
  return { client, calls }
}

test('invalid inputs and missing configuration stop before any request', async () => {
  const inactive = fixture(() => ({}), '')
  assert.equal(inactive.client.configured, false)
  await assert.rejects(inactive.client.search('Movie'), { status: 503 })
  assert.equal(inactive.calls.length, 0)
  const { client, calls } = fixture(() => ({}))
  assert.equal(client.configured, true)
  for (const request of [
    client.find('../abc', 'movie'), client.find('tt1234567', 'tv'),
    client.search(' '), client.search('Test', 'invalid'), client.search('Test', 'all', 501),
    client.browse('all'), client.browse('movie', 0), client.browse('series', 1, 'invalid'),
    client.details('movie', '23?foo'), client.details('series', 1.5), client.details('all', 1),
  ]) await assert.rejects(request, { status: 400 })
  assert.equal(calls.length, 0)
})

test('IMDb lookup shares cached results across movie and series queries', async () => {
  const { client, calls } = fixture((url, init) => {
    assert.equal(url.searchParams.get('external_source'), 'imdb_id')
    assert.ok(init.headers.Authorization?.startsWith('Bearer '))
    assert.ok(!url.searchParams.has('api_key'))
    return { movie_results: [{ id: 1, adult: true }, { id: 2 }], tv_results: [] }
  })
  assert.equal(await client.find('tt1234567', 'movie'), 2)
  assert.equal(await client.find('tt1234567', 'series'), null)
  assert.deepEqual(calls, ['/3/find/tt1234567'])
})

test('multi-search encodes query text and returns movies and series only', async () => {
  const { client } = fixture(url => {
    assert.equal(url.pathname, '/3/search/multi')
    assert.equal(url.searchParams.get('query'), 'A & B')
    assert.equal(url.searchParams.get('include_adult'), 'false')
    assert.equal(url.searchParams.get('page'), '2')
    return {
      results: [
        { id: 1, media_type: 'person', name: 'Actor' },
        { id: 2, media_type: 'movie', title: 'Hidden', adult: true },
        { id: 3, media_type: 'movie', title: 'A', genre_ids: [878, 28], vote_average: 7.68, release_date: '2012-04-03' },
        { id: 4, media_type: 'tv', name: 'B', genre_ids: [10765], first_air_date: '2022-04-03' },
      ],
      total_results: 15000, total_pages: 750,
    }
  })
  const page = await client.search(' A & B ', 'all', '2')
  assert.deepEqual([page.page, page.totalPages, page.totalResults], [2, 500, 15000])
  assert.deepEqual(page.results.map(t => [t.tmdb.id, t.type, t.year, t.genres]), [
    [3, 'movie', 2012, ['Sci-Fi', 'Action']], [4, 'series', 2022, ['Sci-Fi & Fantasy']],
  ])
  assert.equal(page.results[0].rating, 7.7)
  assert.ok(page.results.every(t => !('id' in t) && t.embed === '' && t.episodes.length === 0))
})

test('typed search and browse select only supported paths', async () => {
  const { client, calls } = fixture(() => ({ results: [] }))
  await client.search('A', 'movie')
  await client.search('A', 'series')
  await client.browse('movie')
  await client.browse('series', 2, 'top_rated')
  await client.browse('movie', 1, 'trending')
  assert.deepEqual(calls, [
    '/3/search/movie', '/3/search/tv', '/3/movie/popular', '/3/tv/top_rated', '/3/trending/movie/week',
  ])
})

test('movie details include a trailer, production metadata and bounded credits', async () => {
  const { client } = fixture(url => {
    assert.equal(url.pathname, '/3/movie/12')
    assert.equal(url.searchParams.get('append_to_response'), 'videos,credits,external_ids')
    return {
      id: 12, title: 'Example', original_title: 'Exemple', tagline: 'Subtitle', overview: 'Plot',
      original_language: 'fr', release_date: '2024-04-04', status: 'Released', runtime: 167,
      imdb_id: 'tt12345678', vote_average: 8.43, vote_count: 125, poster_path: '/a.jpg', backdrop_path: '/b.jpg',
      production_countries: [{ name: 'France' }], genres: [{ name: 'Science Fiction' }],
      credits: {
        cast: Array.from({ length: 20 }, (_, i) => ({ name: 'Name ' + i, character: 'Role', profile_path: '/p.jpg' })),
        crew: [{ job: 'Actor', name: 'Actor' }, { job: 'Director', name: 'Director' }],
      },
      videos: { results: [
        { site: 'YouTube', key: 'not/a/video', type: 'Trailer', official: true },
        { site: 'YouTube', key: 'abcdefghijk', type: 'Trailer' },
        { site: 'YouTube', key: 'ABCDEFGHIJK', type: 'Trailer', official: true },
      ] },
    }
  })
  const item = await client.details('movie', '12')
  assert.equal(item.title, 'Example')
  assert.equal(item.description, 'Plot')
  assert.equal(item.duration, '2h 47m')
  assert.equal(item.trailer, 'https://www.youtube.com/embed/ABCDEFGHIJK')
  assert.equal(item.poster, 'https://image.tmdb.org/t/p/w500/a.jpg')
  assert.equal(item.backdrop, 'https://image.tmdb.org/t/p/w1280/b.jpg')
  assert.deepEqual(item.genres, ['Sci-Fi'])
  assert.deepEqual(item.tmdb.creators, ['Director'])
  assert.equal(item.tmdb.cast.length, 12)
  assert.equal(item.tmdb.imdbId, 'tt12345678')
  assert.equal(item.tmdb.language, 'French')
  assert.deepEqual(item.tmdb.countries, ['France'])
  assert.equal(item.tmdb.voteCount, 125)
  assert.equal(item.embed, '')
  assert.equal(item.featured, false)
})

test('series episodes stay separate from playable entries and never mutate the cache', async () => {
  const { client, calls } = fixture(url => {
    if (url.pathname.endsWith('/season/2')) return new Response(null, { status: 404 })
    if (url.pathname.endsWith('/season/1')) return { episodes: [
      { episode_number: 2, name: 'Finale', adult: true },
      { episode_number: 1, name: 'Pilot', overview: 'Plot', air_date: '2019-05-01', runtime: 50, still_path: '/shot.jpg' },
    ] }
    return {
      id: 456, name: 'Show', created_by: [{ name: 'Creator' }], external_ids: { imdb_id: 'tt1111111' },
      aggregate_credits:{cast:[{name:'Lead',roles:[{character:'Hero'}]}]},
      number_of_seasons: 2, seasons: [{ season_number: 0 }, { season_number: 2 }, { season_number: 1 }],
    }
  })
  const info = await client.details('series', 456)
  assert.deepEqual(calls, ['/3/tv/456'])
  assert.equal(info.duration, '2 Seasons')
  assert.equal(info.tmdb.imdbId, 'tt1111111')
  assert.deepEqual(info.tmdb.creators, ['Creator'])
  assert.equal(info.tmdb.cast[0].character, 'Hero')
  const show = await client.details('series', 456, { episodes: true })
  assert.deepEqual(calls, ['/3/tv/456', '/3/tv/456/season/1', '/3/tv/456/season/2'])
  assert.deepEqual(show.episodes, [])
  assert.deepEqual(show.tmdb.seasons[0].episodes, [{
    season: 1, episode: 1, title: 'Pilot', description: 'Plot', airDate: '2019-05-01',
    duration: '50m', still: 'https://image.tmdb.org/t/p/w300/shot.jpg',
  }])
  assert.deepEqual(show.tmdb.seasons[1].episodes, [])
  assert.deepEqual(info.tmdb.seasons[0].episodes, [])
  assert.deepEqual((await client.details('series', 456)).tmdb.seasons[0].episodes, [])
})

test('concurrent calls deduplicate identical requests and limit simultaneous fetches', async () => {
  let active = 0, peak = 0
  const { client, calls } = fixture(async () => {
    peak = Math.max(peak, ++active)
    await wait(2)
    active--
    return { results: [] }
  })
  await Promise.all(Array.from({ length: 24 }, (_, i) => client.browse('movie', 1 + i % 12)))
  assert.equal(calls.length, 12)
  assert.equal(peak, 4)
})

test('credentials and untrusted error bodies stay out of client errors', async () => {
  const fake = 'a'.repeat(32)
  const { client, calls } = fixture(url => {
    assert.ok(url.searchParams.get('api_key') === fake)
    throw new Error(url.href)
  }, fake)
  for (let i = 0; i < 2; i++) {
    await assert.rejects(client.browse('movie'), err => err.status === 502 && !err.stack.includes(fake))
  }
  assert.equal(calls.length, 2)
  for (const [upstream, status] of [[401, 503], [404, 404], [429, 429], [500, 502]]) {
    const { client } = fixture(() => new Response(fake, { status: upstream }))
    await assert.rejects(client.details('movie', 1), err => err.status === status && !err.stack.includes(fake))
  }
  const adult = fixture(() => ({ id: 1, title: 'Hidden', adult: true }))
  await assert.rejects(adult.client.details('movie', 1), { status: 404 })
})
