import * as http from 'node:http'
import * as tls from 'node:tls'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseEnv } from 'node:util'
import { createTMDB } from './tmdb.mjs'

// The API key is only available to the Node process. Neither the configuration
// nor the import job is served as a client asset.
export function configuredTMDB(root) {
  const file = join(root, '.env.local')
  const apiKey = (process.env.TMDB_API_KEY || (existsSync(file) && parseEnv(readFileSync(file, 'utf8')).TMDB_API_KEY) || '').trim()
  return createTMDB({apiKey})
}

export function setupNetwork() {
  if (process.env.HTTPS_PROXY || process.env.https_proxy) {
    http.setGlobalProxyFromEnv?.()
    if (tls.setDefaultCACertificates && tls.getCACertificates) {
      tls.setDefaultCACertificates([...tls.getCACertificates('default'), ...tls.getCACertificates('system')])
    }
  }
}

// Keep the app's ID, all playback URLs, and any hand-picked or locally stored
// images. Retain the remote artwork references for future comparison.
export function enrich(item, details) {
  if (details.type !== item.type || (item.tmdb && details.tmdb.id !== item.tmdb.id)) {
    throw new Error('Mismatched TMDB title.')
  }
  const result = {...item}
  for (const key of ['title', 'year', 'duration', 'description', 'genres', 'rating']) {
    if (Array.isArray(details[key]) ? details[key].length : details[key]) result[key] = details[key]
  }
  for (const key of ['poster', 'backdrop', 'trailer']) {
    if (!item[key] || item[key] === item.tmdb?.[key]) result[key] = details[key] || item[key]
  }
  result.tmdb = metadata(details)
  return result
}

export function metadata(details) {
  const {tmdb,poster,backdrop,trailer} = details
  return {...tmdb,poster,backdrop,trailer}
}

// Work from a snapshot, then compare against the live records. An admin edit
// made while TMDB was responding always wins.
export async function refreshCatalog(db, client) {
  const original = db.all().filter(t => t.tmdb?.id)
  const queue = [...original]
  const updates = new Map()
  let updated = 0
  async function worker() {
    while(queue.length) {
      const item = queue.shift()
      try {
        const latest = await client.details(item.type, item.tmdb.id, {episodes:true})
        updates.set(item.id, {before:JSON.stringify(item), after:enrich(item,latest)})
      } catch {
        // A partial outage must not clear previously saved metadata or links.
      }
    }
  }
  await Promise.all([worker(),worker(),worker()])
  const titles = db.all().map(item => {
    const update = updates.get(item.id)
    if (!update || update.before !== JSON.stringify(item)) return item
    updated++
    return update.after
  })
  if (updated) db.save(titles)
  return {updated, skipped:original.length-updated}
}
