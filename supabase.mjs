import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseEnv } from 'node:util'

function fail(status,message) {
  throw Object.assign(new Error(message),{status})
}

export function supabaseCatalog(root, env=process.env, send=fetch) {
  const path=join(root,'.env.local')
  const local=existsSync(path)?parseEnv(readFileSync(path,'utf8')):{}
  const url=(env.SUPABASE_URL || local.SUPABASE_URL || '').trim().replace(/\/$/,'')
  const key=(env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY || local.SUPABASE_SECRET_KEY || local.SUPABASE_SERVICE_ROLE_KEY || '').trim()
  async function query(params,method='GET',body) {
    if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url) || !key || key.startsWith('sb_publishable_'))
      fail(503,'Set SUPABASE_URL and SUPABASE_SECRET_KEY on the server.')
    const headers={apikey:key,Prefer:'return=representation','Content-Type':'application/json'}
    if(!key.startsWith('sb_secret_')) headers.Authorization='Bearer '+key
    let response, rows
    try {
      response=await send(url+'/rest/v1/velora_titles?'+new URLSearchParams(params),{
        method,headers,body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(15000)
      })
      if(response.ok) rows=await response.json()
    } catch {fail(503,'Could not reach the Supabase catalog.')}
    if(response.status===409) fail(409,'Already in the catalog. Edit the existing title instead.')
    if(!response.ok || !Array.isArray(rows)) fail(503,'Check the Supabase configuration and velora_titles table.')
    return rows
  }
  return {
    async rows() {
      const rows=[]
      let before
      for(;;) {
        const page=await query({order:'position.desc',limit:250,...(before?{position:'lt.'+before}:{})})
        rows.push(...page)
        if(page.length<250) return rows
        before=page.at(-1).position
      }
    },
    async get(id) {
      const [row]=await query({id:'eq.'+id})
      if(!row) fail(404,'Title not found.')
      return row
    },
    async add(item) {
      await query({},'POST',{id:item.id,title_data:item})
    },
    async change(row,item) {
      const rows=await query({id:'eq.'+row.id,revision:'eq.'+row.revision},item?'PATCH':'DELETE',
        item?{title_data:item,revision:randomUUID()}:undefined)
      if(!rows.length) fail(409,'Catalog changed. Reload and try again.')
    }
  }
}
