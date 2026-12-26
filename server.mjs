import { createServer } from 'node:http'
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import {
  createReadStream, mkdirSync, readFileSync, realpathSync, renameSync,
  statSync, writeFileSync,
} from 'node:fs'
import { dirname, extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createTMDB } from './tmdb.mjs'
import { configuredTMDB, metadata, refreshCatalog, setupNetwork } from './tmdb-catalog.mjs'

const here = fileURLToPath(import.meta.url)
const sessionSeconds = 12 * 60 * 60
const loginWindow = 5 * 60 * 1000

function fail(status, message) {
  throw Object.assign(new Error(message), { status })
}

function json(res, status, result) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(result))
}

async function readBody(req) {
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
    fail(415, 'Expected a JSON request.')
  }
  const chunks = []
  let length = 0
  for await (const chunk of req) {
    length += chunk.length
    if (length > 1024 * 1024) fail(413, 'The request exceeds 1 MB.')
    chunks.push(chunk)
  }
  let data
  try {
    data = JSON.parse(Buffer.concat(chunks).toString())
  } catch {
    fail(400, 'Invalid JSON.')
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail(400, 'Expected an object.')
  return data
}

function text(value = '', max = 200) {
  if (typeof value !== 'string' || value.length > max) fail(400, `Expected text up to ${max} characters.`)
  return value.trim()
}

// Store just the URL. Markup, styles and events from pasted embed codes are discarded.
function link(value, artwork = false) {
  let url = text(value, 16000).replace(/\\([<>:"'/])/g, '$1')
  if (!url) return ''
  if (artwork && /^\/art\/[\w./-]+$/.test(url) && !url.includes('..')) return url
  if (!artwork && url.includes('<')) {
    const src = /<iframe\b[^>]*?\ssrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i.exec(url)
    if (!src) fail(400, 'The iframe needs a source URL.')
    url = (src[1] || src[2] || src[3]).trim().replace(/&(?:amp|#38);/gi, '&')
  }
  const error = artwork ? 'Enter an HTTPS image URL.' : 'Enter an HTTPS embed URL or iframe code.'
  if (!/^https:\/\//i.test(url) || /[\s<>"\\]/.test(url)) fail(400, error)
  let parsed
  try {
    parsed = new URL(url)
  } catch {
    fail(400, error)
  }
  if (parsed.username || parsed.password || !parsed.hostname) fail(400, error)
  return parsed.href
}

function normalize(data, previous, tmdb = previous?.tmdb) {
  const { type, year, rating = 0, genres = [], episodes = [] } = data
  const title = text(data.title)
  if (!title) fail(400, 'Enter a title.')
  if (!['movie', 'series'].includes(type)) fail(400, 'Choose Movie or Series.')
  if (previous?.tmdb && previous.type !== type) fail(400, 'The media type is linked to TMDB.')
  if (!Number.isInteger(year) || year < 1800 || year > 9999) fail(400, 'Enter a four-digit release year.')
  if (!Number.isFinite(rating) || rating < 0 || rating > 10) fail(400, 'Rating must be between 0 and 10.')
  if (!Array.isArray(genres) || genres.length > 30) fail(400, 'Enter up to 30 genres.')
  if (!Array.isArray(episodes)) fail(400, 'Invalid episode list.')

  const used = new Set()
  const items = type === 'movie' ? [] : episodes.map(item => {
    const { season, episode } = item || {}
    if (![season, episode].every(n => Number.isSafeInteger(n) && n >= 1)) {
      fail(400, 'Season and episode numbers must start at 1.')
    }
    const key = `S${season} E${episode}`
    if (used.has(key)) fail(400, `${key} appears twice.`)
    used.add(key)
    const embed = link(item.embed)
    if (!embed) fail(400, `Add an embed link for ${key}.`)
    return { season, episode, title: text(item.title) || `Episode ${episode}`, embed }
  })
  items.sort((a, b) => a.season - b.season || a.episode - b.episode)
  const embed = link(data.embed)
  const trailer = link(data.trailer ?? previous?.trailer)
  if (!tmdb && !embed && !items.length && !(previous?.trailer && trailer)) fail(400, 'Add an embed link.')
  return {
    id: previous?.id || randomUUID(), title, type, year, rating,
    tmdb,
    addedAt: previous ? previous.addedAt : new Date().toISOString(),
    duration: text(data.duration), genres: [...new Set(genres.map(g => text(g, 60)).filter(Boolean))],
    description: text(data.description, 8000), poster: link(data.poster, true),
    backdrop: link(data.backdrop, true), embed, episodes: items, featured: data.featured === true, trailer,
  }
}

// There is one writer (this process). Keep each read-modify-rename synchronous so
// simultaneous saves cannot overwrite one another or expose a partial JSON file.
function catalog(root) {
  const file = join(root, 'data', 'titles.json')
  const seed = join(root, 'catalog.json')
  return {
    all() {
      return JSON.parse(readFileSync(statSync(file, { throwIfNoEntry: false }) ? file : seed, 'utf8'))
    },
    save(titles) {
      mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
      writeFileSync(file + '.tmp', JSON.stringify(titles, null, 2), { mode: 0o600 })
      renameSync(file + '.tmp', file)
    },
  }
}

function apiHandler(root, pin, tmdb) {
  const db = catalog(root)
  const sessions = new Map()
  const failures = new Map()
  const secret = Buffer.from(pin)
  let refreshing = false

  return async (req, res, path) => {
    const method = req.method
    if (method !== 'GET' && ['same-site', 'cross-site'].includes(req.headers['sec-fetch-site'])) {
      fail(403, 'Open the admin panel on this site.')
    }
    const token = /(?:^|;\s*)admin_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie)?.[1]
    const authenticated = sessions.get(token) > Date.now()
    const secure = req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https'
    const cookie = `; Path=/api; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`

    if (path === '/api/session' && method === 'GET') return json(res, 200, { authenticated })
    if (path === '/api/logout' && method === 'POST') {
      sessions.delete(token)
      res.setHeader('Set-Cookie', 'admin_session=; Max-Age=0' + cookie)
      return json(res, 200, { authenticated: false })
    }
    if (path === '/api/login' && method === 'POST') {
      const { pin } = await readBody(req)
      const ip = req.socket.remoteAddress
      const now = Date.now()
      for (const [key, entry] of failures) if (entry.until <= now) failures.delete(key)
      for (const [key, expiry] of sessions) if (expiry <= now) sessions.delete(key)
      const attempts = failures.get(ip) || { count: 0, until: now + loginWindow }
      if (attempts.count >= 8) {
        res.setHeader('Retry-After', Math.ceil((attempts.until - now) / 1000))
        fail(429, 'Too many attempts. Try again in a few minutes.')
      }
      const supplied = Buffer.from(typeof pin === 'string' ? pin : '')
      if (supplied.length !== secret.length || !timingSafeEqual(supplied, secret)) {
        attempts.count++
        failures.set(ip, attempts)
        fail(401, 'Incorrect PIN. Try again.')
      }
      failures.delete(ip)
      sessions.delete(token)
      const id = randomBytes(32).toString('hex')
      sessions.set(id, now + sessionSeconds * 1000)
      res.setHeader('Set-Cookie', `admin_session=${id}; Max-Age=${sessionSeconds}` + cookie)
      return json(res, 200, { authenticated: true })
    }
    if (path === '/api/titles' && method === 'GET') return json(res, 200, db.all())
    if (!authenticated) fail(401, 'Sign in to manage titles.')
    if (path.startsWith('/api/tmdb/')) {
      const params = new URLSearchParams(req.url.slice(req.url.indexOf('?')+1))
      const type = params.get('type') || 'all'
      const page = params.get('page') || 1
      if (path === '/api/tmdb/status' && method === 'GET') {
        return json(res, 200, {configured:tmdb.configured})
      }
      if (path === '/api/tmdb/connect' && method === 'POST') {
        if (tmdb.configured) fail(409, 'TMDB is already connected.')
        const {apiKey} = await readBody(req)
        if (!/^[0-9a-f]{32}$/i.test(text(apiKey, 128))) fail(400, 'Enter the 32-character TMDB API key.')
        const next = createTMDB({apiKey:apiKey.trim()})
        await next.browse('movie')
        // Only initialize a new, private configuration. Never replace a server secret.
        try {
          writeFileSync(join(root, '.env.local'), 'TMDB_API_KEY=' + apiKey.trim() + '\n', {mode:0o600, flag:'wx'})
        } catch {
          fail(409, 'Set TMDB_API_KEY in the existing server environment and restart Velora.')
        }
        tmdb = next
        return json(res, 200, {configured:true})
      }
      if (!tmdb.configured) fail(503, 'Connect TMDB to import titles.')
      if (path === '/api/tmdb/search' && method === 'GET') {
        const q = text(params.get('q'))
        if (/^tt\d{7,10}$/.test(q)) {
          const types = type === 'all' ? ['movie','series'] : [type]
          const results = (await Promise.all(types.map(async kind => {
            const id = await tmdb.find(q,kind)
            return id && tmdb.details(kind,id)
          }))).filter(Boolean)
          return json(res,200,{results,page:1,totalPages:1,totalResults:results.length})
        }
        return json(res, 200, await tmdb.search(q,type,page))
      }
      if (path === '/api/tmdb/browse' && method === 'GET') {
        return json(res, 200, await tmdb.browse(type,page,params.get('category') || 'popular'))
      }
      if (path === '/api/tmdb/details' && method === 'GET') {
        return json(res, 200, await tmdb.details(type,params.get('id'),{episodes:params.get('episodes')==='1'}))
      }
      if (path === '/api/tmdb/refresh' && method === 'POST') {
        if (refreshing) fail(409, 'A refresh is already running.')
        refreshing = true
        try {
          return json(res,200,await refreshCatalog(db,tmdb))
        } finally {
          refreshing = false
        }
      }
      fail(404,'Unknown endpoint.')
    }
    if (path === '/api/titles' && method === 'POST') {
      const data = await readBody(req)
      // Only accept the reference from the browser. Credits, seasons and other
      // imported fields must come from the authenticated TMDB client.
      const imported = data.tmdb ? metadata(await tmdb.details(data.type,data.tmdb.id,{episodes:true})) : undefined
      const item = normalize(data, undefined, imported)
      const titles = db.all()
      if (imported && titles.some(t => t.type===item.type && t.tmdb?.id===imported.id)) {
        fail(409, 'Already in the catalog. Edit the existing title instead.')
      }
      db.save([item, ...titles])
      return json(res, 201, item)
    }
    const match = /^\/api\/titles\/([\w-]+)$/.exec(path)
    if (match && ['PUT', 'DELETE'].includes(method)) {
      const data = method === 'PUT' && await readBody(req)
      const titles = db.all()
      const index = titles.findIndex(item => item.id === match[1])
      if (index < 0) fail(404, 'Title not found.')
      if (method === 'DELETE') titles.splice(index, 1)
      else titles[index] = normalize(data, titles[index])
      db.save(titles)
      return json(res, 200, method === 'DELETE' ? { deleted: true } : titles[index])
    }
    fail(404, 'Unknown endpoint.')
  }
}

const mime = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.avif': 'image/avif', '.gif': 'image/gif',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.json': 'application/json',
}

function serveAsset(dist, req, res, path) {
  if (!['GET', 'HEAD'].includes(req.method)) fail(405, 'Method not allowed.')
  if (!extname(path)) path = '/index.html'
  const file = resolve(dist, '.' + path)
  if (!file.startsWith(dist + sep)) fail(404, 'File not found.')
  const stat = statSync(file, { throwIfNoEntry: false })
  if (!stat?.isFile() || !realpathSync(file).startsWith(realpathSync(dist) + sep)) {
    fail(404, 'File not found.')
  }
  const ext = extname(file).toLowerCase()
  const etag = `W/"${stat.size}-${stat.mtimeMs}"`
  res.setHeader('ETag', etag)
  res.setHeader('Content-Type', mime[ext] || 'application/octet-stream')
  res.setHeader('Cache-Control', path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache')
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304)
    return res.end()
  }
  res.setHeader('Content-Length', stat.size)
  if (req.method === 'HEAD') return res.end()
  createReadStream(file).on('error', () => res.destroy()).pipe(res)
}

export function createApp({ root = dirname(here), pin = process.env.ADMIN_PIN || '9870', tmdb = configuredTMDB(root) } = {}) {
  const api = apiHandler(root, pin, tmdb)
  return createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; font-src 'self' data:; frame-src https:; object-src 'none'; base-uri 'none'; form-action 'self'")
    try {
      let path
      try {
        path = decodeURIComponent(req.url.split('?')[0])
      } catch {
        fail(400, 'Invalid URL.')
      }
      if (!path.startsWith('/') || path.includes('\0')) fail(400, 'Invalid URL.')
      if (path.startsWith('/api/')) await api(req, res, path)
      else serveAsset(join(root, path.startsWith('/art/') ? 'public' : 'dist'), req, res, path)
    } catch (err) {
      if (!err.status) console.error(err)
      json(res, err.status || 500, { error: err.status ? err.message : 'Server error. Try again later.' })
    }
  })
}

if (process.argv[1] === here) {
  setupNetwork()
  const port = Number(process.env.PORT || 3000)
  createApp().listen(port, '0.0.0.0', () => console.log(`Listening on port ${port}`))
}
