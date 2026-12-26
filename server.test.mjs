import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { once } from 'node:events'
import { createApp } from './server.mjs'

const movie = { title: 'Demo', type: 'movie', year: 2025, embed: 'https://example.org/movie' }
const seed = { ...movie, id: 'sample', embed: '', trailer: 'https://example.org/trailer' }

async function fixture(t) {
  const root = mkdtempSync(join(process.cwd(), '.catalog-test-'))
  writeFileSync(join(root, 'catalog.json'), JSON.stringify([seed]))
  mkdirSync(join(root, 'dist'))
  writeFileSync(join(root, 'dist/index.html'), 'app')
  symlinkSync(join(root, 'catalog.json'), join(root, 'dist/link.json'))
  let server, base, cookie
  async function start() {
    server = createApp({ root, pin: '9870' }).listen(0, '127.0.0.1')
    await once(server, 'listening')
    base = 'http://127.0.0.1:' + server.address().port
  }
  function stop() {
    server.close()
    server.closeAllConnections()
  }
  t.after(() => {
    stop()
    rmSync(root, { recursive: true, force: true })
  })
  await start()

  async function api(path, method = 'GET', data, status = 200) {
    const response = await fetch(base + '/api/' + path, {
      method,
      headers: { 'Content-Type': 'application/json', Cookie: cookie || '' },
      body: JSON.stringify(data),
    })
    const result = await response.json()
    assert.equal(response.status, status, JSON.stringify(result))
    if (status >= 400) assert.ok(result.error)
    return result
  }
  async function login() {
    const response = await fetch(base + '/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-Proto': 'https' },
      body: JSON.stringify({ pin: '9870' }),
    })
    const set = response.headers.get('set-cookie')
    assert.match(set, /HttpOnly; SameSite=Strict; Secure/)
    cookie = set.split(';')[0]
    assert.ok((await response.json()).authenticated)
  }
  return { api, login, base, restart: async () => { stop(); await start() } }
}

test('public SPA serves nested routes without exposing files outside dist', async t => {
  const { base, api } = await fixture(t)
  const app = await fetch(base + '/admin')
  assert.equal(await app.text(), 'app')
  const cached = await fetch(base + '/admin', { headers: { 'If-None-Match': app.headers.get('etag') } })
  assert.equal(cached.status, 304)
  assert.equal((await fetch(base + '/link.json')).status, 404)
  assert.equal((await fetch(base + '/..%2Fcatalog.json')).status, 404)
  assert.equal((await fetch(base + '/%zz')).status, 400)
  assert.deepEqual(await api('titles'), [seed])
})

test('admin access requires a valid server session and logout revokes it', async t => {
  const { api, login } = await fixture(t)
  await api('login', 'POST', { pin: '0000' }, 401)
  assert.equal((await api('session')).authenticated, false)
  await api('titles', 'POST', movie, 401)
  await api('titles/sample', 'PUT', movie, 401)
  await api('titles/sample', 'DELETE', undefined, 401)
  await login()
  assert.ok((await api('session')).authenticated)
  await api('logout', 'POST')
  assert.equal((await api('session')).authenticated, false)
  await api('titles', 'POST', movie, 401)
})

test('too many PIN attempts temporarily throttles login', async t => {
  const { api } = await fixture(t)
  for (let i = 0; i < 8; i++) await api('login', 'POST', { pin: '0000' }, 401)
  await api('login', 'POST', { pin: '9870' }, 429)
})

test('escaped iframe input saves only the HTTPS URL, and edits persist across restarts', async t => {
  const { api, login, restart } = await fixture(t)
  await login()
  const embed = '\\<div style="position:relative">\\<iframe src="https\\://hdplay4u.net/tt27988879" width="560" height="315" allowfullscreen>\\</iframe>\\</div>'
  const item = await api('titles', 'POST', { ...movie, embed }, 201)
  assert.equal(item.embed, 'https://hdplay4u.net/tt27988879')
  const edited = await api('titles/' + item.id, 'PUT', { ...item, title: 'Edited' })
  assert.equal(edited.title, 'Edited')
  const sample = await api('titles/sample', 'PUT', { ...seed, featured: true })
  assert.equal(sample.trailer, seed.trailer)
  await restart()
  assert.equal((await api('session')).authenticated, false)
  assert.deepEqual(await api('titles'), [edited, sample])
  await login()
  await api('titles/' + item.id, 'DELETE')
  assert.deepEqual(await api('titles'), [sample])
})

test('rejects unsafe or missing URLs and invalid ratings', async t => {
  const { api, login } = await fixture(t)
  await login()
  for (const embed of ['', 'http://example.com', '<iframe src="javascript:alert(1)">', '<script>', 'data:text/html,hello']) {
    await api('titles', 'POST', { ...movie, embed }, 400)
  }
  await api('titles', 'POST', { ...movie, poster: '/api/session' }, 400)
  await api('titles', 'POST', { ...movie, rating: 12 }, 400)
  assert.deepEqual(await api('titles'), [seed])
})

test('series groups episodes by season, rejects duplicates and decodes iframe queries', async t => {
  const { api, login } = await fixture(t)
  await login()
  const show = { ...movie, type: 'series', embed: '' }
  const ep = { season: 1, episode: 2, embed: '<iframe src="https://example.org/?s=1&amp;e=2">' }
  await api('titles', 'POST', { ...show, episodes: [ep, ep] }, 400)
  const saved = await api('titles', 'POST', { ...show, episodes: [{ ...ep, season: 2 }, ep] }, 201)
  assert.deepEqual(saved.episodes[0], { ...ep, title: 'Episode 2', embed: 'https://example.org/?s=1&e=2' })
})

test('simultaneous additions are all persisted', async t => {
  const { api, login } = await fixture(t)
  await login()
  const saved = await Promise.all([1, 2, 3, 4].map(i => api('titles', 'POST', { ...movie, title: 'Movie ' + i }, 201)))
  const titles = await api('titles')
  assert.equal(titles.length, 5)
  for (const item of saved) assert.ok(titles.some(t => t.id === item.id))
})
