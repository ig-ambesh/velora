import React, {useEffect, useState, useCallback} from 'react'
import {ChevronLeft, Download, Film, LoaderCircle, LockKeyhole, LogOut, Pencil, Plus, RefreshCw, Search, Star, Trash2, TvMinimal, X} from 'lucide-react'
import {request, byQuery, typeName, playable} from './data'
import {ImageArt, Modal} from './common'
import TmdbPicker from './TmdbPicker'

const blank = {
  title:'',type:'movie',year:new Date().getFullYear(),rating:'',duration:'',genres:[],
  description:'',poster:'',backdrop:'',embed:'',episodes:[],featured:false,trailer:''
}

function Login({onLogin,go}) {
  const [pin,setPin] = useState('')
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  async function submit(e){
    e.preventDefault()
    setBusy(true)
    try {
      await request('login','POST',{pin})
      onLogin()
    } catch(err) {
      setError(err.message)
      setPin('')
    } finally {setBusy(false)}
  }
  return <main className="gate">
    <form onSubmit={submit} className="access">
      <span className="lock"><LockKeyhole size={26}/></span>
      <h1>Admin Panel</h1>
      <p>Enter your PIN to manage the catalog.</p>
      <input aria-label="Admin PIN" name="pin" type="password" inputMode="numeric" value={pin} maxLength={64} required
        placeholder="Enter PIN" autoComplete="current-password" onChange={e=>{setError('');setPin(e.target.value)}}/>
      {error && <p role="alert" className="error">{error}</p>}
      <button className="btn primary" disabled={busy}>{busy?'Unlocking…':'Unlock panel'}</button>
      <button className="back-link" type="button" onClick={()=>go('')}><ChevronLeft size={17}/> Back to home</button>
    </form>
  </main>
}

function EpisodeEditor({episodes,change,seasons}) {
  const available = (seasons||[]).flatMap(s=>s.episodes)
  function suggested(ep) {
    return available.find(x=>x.season===Number(ep.season) && x.episode===Number(ep.episode))?.title || ''
  }
  function update(i,field,value) {
    change(episodes.map((ep,n)=> {
      if(n!==i) return ep
      const next = {...ep,[field]:value}
      if (['season','episode'].includes(field) && (!ep.title || ep.title === suggested(ep))) {
        next.title = suggested(next)
      }
      return next
    }))
  }
  function append(){
    const prev=episodes.at(-1)
    const next = available.find(x=>!episodes.some(ep=>Number(ep.season)===x.season && Number(ep.episode)===x.episode))
    change([...episodes, next ? {season:next.season,episode:next.episode,title:next.title,embed:''}
      : {season:prev?.season||1,episode:Number(prev?.episode||0)+1,title:'',embed:''}])
  }
  return <div className="episode-editor wide">
    {episodes.map((ep,n)=><div className="episode-input" key={n}>
      <label>Season<input type="number" min="1" value={ep.season} onChange={e=>update(n,'season',e.target.value)} required/></label>
      <label>Episode<input type="number" min="1" value={ep.episode} onChange={e=>update(n,'episode',e.target.value)} required/></label>
      <label>Episode title<input placeholder={'Episode ' + ep.episode} value={ep.title} maxLength="200" onChange={e=>update(n,'title',e.target.value)}/></label>
      <button className="icon" aria-label={'Remove episode ' + (n+1)} type="button" onClick={()=>change(episodes.filter((_,i)=>n!==i))}><X size={18}/></button>
      <label className="wide">Episode embed link or iframe *
        <textarea rows="2" placeholder="https://… or <iframe …>" value={ep.embed} maxLength="16000" required onChange={e=>update(n,'embed',e.target.value)}/>
      </label>
    </div>)}
    <button type="button" className="btn secondary" onClick={append}><Plus size={17}/>Add episode</button>
  </div>
}

function Editor({initial,close,commit}) {
  const [form,setForm]=useState({...initial, year:initial.year||'', genres:initial.genres.join(', '), rating:initial.rating||''})
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const editing = !!form.id
  const series = form.type==='series'
  const change = (key, value) => {
    setForm(prev=>({...prev,[key]:value}))
    setError('')
  }
  const input = key => ({value:form[key],onChange:e=>change(key,e.target.value)})
  async function save(e){
    e.preventDefault()
    setBusy(true)
    try {
      const data = {...form, tmdb:form.tmdb?{id:form.tmdb.id}:undefined, genres:form.genres.split(',').map(g=>g.trim()).filter(Boolean),
        year:Number(form.year),rating:Number(form.rating),
        episodes:series ? form.episodes.map(ep=>({...ep,season:Number(ep.season),episode:Number(ep.episode)})) : []}
      await commit('save',data)
    } catch(err) {setError(err.message)}
    finally {setBusy(false)}
  }
  const name = editing ? 'Edit title' : form.tmdb ? 'Review import' : 'Add title'
  const needsLink = !form.tmdb && !(series && form.episodes.length) && !(editing && initial.trailer && form.trailer)
  return <Modal name={name} close={close} className="editor">
    <form onSubmit={save}>
      <div className="editor-head"><h2>{name}</h2></div>
      <div className="editor-fields">
        {form.tmdb ? <div className="wide imported">
          <ImageArt className="thumb" item={initial}/>
          <div>
            <strong>{typeName(initial)} · TMDB #{initial.tmdb.id}</strong>
            <span>{[form.tmdb.language, form.tmdb.creators.join(', '), series && form.tmdb.seasons.reduce((n,s)=>n+s.episodes.length,0)+' episode listings'].filter(Boolean).join(' · ')}</span>
            {!editing && <small>Only you can see this preview until you publish it.</small>}
          </div>
        </div> : <div className="switch wide">
          <button type="button" aria-pressed={!series} onClick={()=>change('type','movie')}><Film size={18}/>Movie</button>
          <button type="button" aria-pressed={series} onClick={()=>change('type','series')}><TvMinimal size={18}/>Web Series</button>
        </div>}
        <label className="wide">Title *<input maxLength="200" required placeholder={series?'Series title':'Movie title'} {...input('title')}/></label>
        <label>Year *<input type="number" min="1800" max="9999" required {...input('year')}/></label>
        <label>Rating out of 10<input type="number" step="0.1" min="0" max="10" placeholder="8.4" {...input('rating')}/></label>
        <label className="wide">Embed link or iframe {needsLink?'*':''}
          <textarea rows="2" maxLength="16000" required={needsLink} placeholder="Paste an HTTPS player URL or your complete iframe code" {...input('embed')}/>
          {form.tmdb && <small>TMDB supplies title information. Add your own player link for full playback.</small>}
          {series && <small>Use one player for the series, or add links for individual episodes below.</small>}
        </label>
        {series && <EpisodeEditor episodes={form.episodes} seasons={form.tmdb?.seasons} change={value=>change('episodes',value)}/>}
        <label>Genres<input placeholder="Sci-Fi, Adventure" {...input('genres')}/></label>
        <label>{series?'Season count':'Duration'}<input maxLength="200" placeholder={series?'2 Seasons':'2h 15m'} {...input('duration')}/></label>
        <label>Poster URL<input placeholder="https://… (portrait)" {...input('poster')}/></label>
        <label>Backdrop URL<input placeholder="https://… (landscape)" {...input('backdrop')}/></label>
        <label className="wide">Synopsis<textarea rows="3" maxLength="8000" placeholder="What’s the story?" {...input('description')}/></label>
        <label className="wide">Trailer embed link or iframe<input placeholder="Optional trailer" {...input('trailer')}/></label>
        <label className="wide check"><input type="checkbox" checked={form.featured} onChange={e=>change('featured',e.target.checked)}/>Feature on homepage</label>
      </div>
      <div className="editor-foot">
        {error && <p className="error" role="alert">{error}</p>}
        <button type="button" onClick={close} className="btn secondary">Cancel</button>
        <button type="submit" className="btn primary" disabled={busy}>{busy?'Saving…':editing?'Save changes':form.tmdb?'Publish title':'Add title'}</button>
      </div>
    </form>
  </Modal>
}

function DeleteTitle({item,close,commit}) {
  const [error,setError] = useState('')
  return <Modal name="Delete title" close={close} className="confirm">
    <h2>Delete title?</h2>
    <p>“{item.title}” will be removed from the catalog for everyone. This cannot be undone.</p>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="actions">
      <button className="btn secondary" onClick={close}>Cancel</button>
      <button className="btn primary" onClick={()=>commit('delete',item).catch(err=>setError(err.message))}>Delete</button>
    </div>
  </Modal>
}

function TmdbAction({action,close,done,count}) {
  const connect = action==='connect'
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const heading = connect?'Connect TMDB':'Refresh catalog?'
  async function submit(e) {
    e.preventDefault()
    const form=e.currentTarget
    setBusy(true)
    setError('')
    try {
      const data = connect ? {apiKey:form.elements.apiKey.value.trim()} : {}
      if(connect) form.reset()
      const result = await request('tmdb/'+action,'POST',data)
      await done(result)
    }catch(err){setError(err.message)}
    finally{setBusy(false)}
  }
  return <Modal name={heading} close={busy?()=>{}:close} className="confirm">
    <form onSubmit={submit}>
      <h2>{heading}</h2>
      {connect ? <>
        <p>Enter your TMDB API key once for this installation. Velora validates it and stores it on the server.</p>
        <label className="connection-key">TMDB API key
          <input type="password" name="apiKey" autoComplete="off" placeholder="32-character key" required maxLength="32" minLength="32"/>
        </label>
      </> : <p>Replace the metadata on {count} linked {count===1?'title':'titles'} with the latest TMDB details, including any edited descriptions or ratings? Your playback links, custom images, and featured selections will stay in place. No titles will be added.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="btn secondary" disabled={busy} onClick={close}>Cancel</button>
        <button type="submit" className="btn primary" disabled={busy}>
          {busy?<LoaderCircle size={18} className="spin"/>:null}
          {connect ? busy?'Connecting…':'Connect' : busy?'Refreshing…':'Refresh'}
        </button>
      </div>
    </form>
  </Modal>
}

export default function Admin({go,titles,setTitles,notify}){
  const [auth,setAuth] = useState(null)
  const [query,setQuery] = useState('')
  const [editing,setEditing]=useState(null)
  const [deleting,setDeleting]=useState(null)
  const [panel,setPanel]=useState('')
  const [connected,setConnected]=useState(false)
  const linked = titles.filter(t=>t.tmdb).length
  const select = useCallback(item=>{setPanel('');setEditing(item)},[])
  useEffect(()=>{
    request('session').then(s=>setAuth(s.authenticated)).catch(()=>setAuth(false))
  },[])
  useEffect(()=>{
    if(!auth) return
    request('tmdb/status').then(s=>setConnected(s.configured)).catch(()=>setConnected(false))
  },[auth])
  async function actionComplete(result) {
    if (result.configured) {
      setConnected(true)
      setPanel('picker')
      return
    }
    setTitles(await request('titles'))
    setPanel('')
    notify('Updated ' + result.updated + (result.updated===1?' title':' titles') + (result.skipped?' · '+result.skipped+' skipped':''))
  }
  async function lock() {
    try {
      await request('logout','POST')
      setAuth(false)
      setQuery('')
    } catch {notify('Could not lock the panel. Try again.')}
  }
  function close(){setEditing(null);setDeleting(null)}
  async function commit(action,item){
    const removing=action==='delete'
    try {
      const result = await request(item.id?'titles/'+item.id:'titles',removing?'DELETE':item.id?'PUT':'POST',removing?undefined:item)
      setTitles(prev=>removing ? prev.filter(t=>t.id!==item.id) : item.id ? prev.map(t=>t.id===item.id?result:t) : [result,...prev])
      setQuery('')
      close()
      notify(removing ? 'Title deleted' : item.id ? 'Changes saved' : 'Added to catalog')
    } catch(err) {
      if(err.status===401) {
        setAuth(false)
        notify('Session expired. Unlock to continue.')
      }
      else throw err
    }
  }
  if(auth===null) return <main className="waiting"><LoaderCircle className="spin"/></main>
  if(!auth) return <Login onLogin={()=>setAuth(true)} go={go}/>
  const shown = byQuery(titles,query)
  return <main className="wrap browse dashboard">
    <div className="browse-top">
      <h1>Admin Panel</h1>
      <div className="actions">
        <button className="btn secondary" onClick={lock}><LogOut size={17}/>Lock panel</button>
        <button className="btn primary" onClick={()=>setEditing(blank)}><Plus size={20}/>Add title</button>
      </div>
    </div>
    <div className="tmdb-toolbar">
      <div className="tmdb-badge">
        <img src="/tmdb.svg" alt="TMDB" width="104" height="14"/>
        <span>{connected?linked+' linked '+(linked===1?'title':'titles'):'Connect to import metadata'}</span>
      </div>
      <div className="actions">
        {connected && linked>0 && <button className="btn secondary" onClick={()=>setPanel('refresh')}><RefreshCw size={16}/>Refresh</button>}
        <button className="btn secondary import-btn" onClick={()=>setPanel(connected?'picker':'connect')}><Download size={17}/>{connected?'Import from TMDB':'Connect TMDB'}</button>
      </div>
    </div>
    <div className="library">
      <div className="library-head">
        <h2>Catalog <small>{titles.length}</small></h2>
        <div className="find"><Search size={18}/><input aria-label="Search catalog" value={query} placeholder="Search catalog" onChange={e=>setQuery(e.target.value)}/></div>
      </div>
      {shown.map(item=>
        <div className="entry" key={item.id}>
          <ImageArt item={item} className="thumb"/>
          <div className="entry-name"><h3>{item.title}{item.featured && <Star aria-label="Featured" fill="currentColor" size={14}/>}</h3>
            <span>{typeName(item)} · {item.year}</span>
          </div>
          <div className={'availability ' + (playable(item)?'live':'')}>{playable(item)?(item.episodes.length?item.episodes.length + (item.episodes.length===1?' episode':' episodes'):'Player'):item.trailer?'Trailer only':'Details only'}</div>
          <button className="icon" aria-label={'Edit '+item.title} title="Edit" onClick={()=>setEditing(item)}><Pencil size={18}/></button>
          <button className="icon remove" aria-label={'Delete '+item.title} title="Delete" onClick={()=>setDeleting(item)}><Trash2 size={18}/></button>
        </div>
      )}
      {!shown.length && <p className="no-results">{query?'No matching titles.':'Add your first title to start the catalog.'}</p>}
    </div>
    {editing && <Editor initial={editing} close={close} commit={commit}/>}
    {deleting && <DeleteTitle item={deleting} close={close} commit={commit}/>}
    {panel==='picker' && <TmdbPicker titles={titles} close={()=>setPanel('')} select={select}/>}
    {['refresh','connect'].includes(panel) && <TmdbAction action={panel} close={()=>setPanel('')} done={actionComplete} count={linked}/>}
  </main>
}
