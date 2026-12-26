import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { once } from 'node:events'
import { createApp } from './server.mjs'

const movie = { title: 'Demo', type: 'movie', year: 2025, embed: 'https://example.org/movie' }
const seed = { ...movie, id: 'sample', embed: '', trailer: 'https://example.org/trailer' }

import {supabaseCatalog} from './supabase.mjs'
function fakeDatabase(root) {
  const rows=[{id:seed.id,title_data:seed,revision:'original',position:1}]
  let count=1
  return supabaseCatalog(root,{SUPABASE_URL:'https://example.supabase.co',SUPABASE_SECRET_KEY:'sb_secret_test'},async(url,options)=>{
    const params=new URL(url).searchParams
    assert.equal(options.headers.apikey,'sb_secret_test')
    assert.equal(options.headers.Authorization,undefined)
    const data=options.body && JSON.parse(options.body)
    if(options.method==='POST'){
      if(data.title_data.tmdb && rows.some(row=>row.title_data.tmdb?.id===data.title_data.tmdb.id)) return new Response(null,{status:409})
      const row={...data,position:++count,revision:'version'+count}
      rows.unshift(row)
      return Response.json([row])
    }
    const match=rows.filter(row=>['id','revision'].every(k=>!params.has(k)||params.get(k)==='eq.'+row[k]))
    if(options.method==='PATCH') for(const row of match) Object.assign(row,data)
    if(options.method==='DELETE') for(const row of match) rows.splice(rows.indexOf(row),1)
    return Response.json(match)
  })
}
test('missing Supabase configuration never falls back to disk',async()=>{
  await assert.rejects(supabaseCatalog('/missing',{}).rows(),{status:503})
})

async function fixture(t,tmdb) {
  const root = mkdtempSync(join(process.cwd(), '.catalog-test-'))
  writeFileSync(join(root, 'catalog.json'), JSON.stringify([seed]))
  mkdirSync(join(root, 'dist'))
  writeFileSync(join(root, 'dist/index.html'), 'app')
  symlinkSync(join(root, 'catalog.json'), join(root, 'dist/link.json'))
  const db=fakeDatabase(root)
  let server, base, cookie
  async function start() {
    server = createApp({ root, pin: '9870',tmdb,db }).listen(0, '127.0.0.1')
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

test('only an authenticated admin can search, preview, publish or refresh TMDB items', async t => {
  let calls = 0
  const film = {
    ...movie, embed:'', genres:['Drama'], description:'First synopsis', rating:7, year:2020,
    tmdb:{id:123,cast:[{name:'A. Actor'}],seasons:[],creators:[]}, poster:'https://example.org/art.jpg'
  }
  const tmdb = {
    configured:true,
    search:async()=>{calls++;return {results:[film]}},
    details:async()=>{calls++;return film},
    find:async()=>123
  }
  const {api,login,restart} = await fixture(t,tmdb)
  const paths = ['tmdb/status','tmdb/search?q=Demo','tmdb/browse?type=movie','tmdb/details?type=movie&id=123']
  for (const path of paths) await api(path,'GET',undefined,401)
  await api('tmdb/refresh','POST',{},401)
  await api('tmdb/connect','POST',{},401)
  assert.equal(calls,0)
  await login()
  assert.deepEqual(await api('tmdb/status'),{configured:true})
  assert.equal((await api(paths[1])).results.length,1)
  await api(paths[3])
  assert.deepEqual(await api('titles'),[seed])
  const item = await api('titles','POST',{...film,tmdb:{id:123,cast:[]}},201)
  assert.deepEqual(item.tmdb.cast,film.tmdb.cast)
  await api('titles','POST',film,409)
  await api('titles/'+item.id,'PUT',{...item,embed:movie.embed,featured:true})
  film.description = 'New synopsis'
  const result = await api('tmdb/refresh','POST',{})
  assert.deepEqual(result,{updated:1,skipped:0})
  await restart()
  const [updated, untouched] = await api('titles')
  assert.equal(updated.id,item.id)
  assert.equal(updated.embed,movie.embed)
  assert.equal(updated.featured,true)
  assert.equal(updated.description,film.description)
  assert.deepEqual(untouched,seed)
  await api('tmdb/status','GET',undefined,401)
})

test('refresh does not overwrite an edit made while TMDB is responding', async t=>{
  const film={...movie,tmdb:{id:123},description:'Remote'}
  const tmdb={configured:true,details:async()=>film}
  const {api,login} = await fixture(t,tmdb)
  await login()
  const item=await api('titles','POST',film,201)
  const started=Promise.withResolvers(), waiting=Promise.withResolvers()
  tmdb.details=async()=>{started.resolve();return waiting.promise}
  const refresh = api('tmdb/refresh','POST',{})
  await started.promise
  await api('titles/'+item.id,'PUT',{...item,description:'Edited locally'})
  waiting.resolve(film)
  assert.deepEqual(await refresh,{updated:0,skipped:1})
  assert.equal((await api('titles'))[0].description,'Edited locally')
})
