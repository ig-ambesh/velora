import React, {useEffect, useState} from 'react'
import {ChevronLeft, Film, LoaderCircle, LockKeyhole, LogOut, Pencil, Plus, Search, Star, Trash2, TvMinimal, X} from 'lucide-react'
import {request, byQuery, typeName, playable} from './data'
import {ImageArt, Modal} from './common'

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

function EpisodeEditor({episodes,change}) {
  function update(i,field,value) {
    change(episodes.map((ep,n)=> n===i ? {...ep,[field]:value}:ep))
  }
  function append(){
    const prev=episodes.at(-1)
    change([...episodes,{season:prev?.season||1,episode:Number(prev?.episode||0)+1,title:'',embed:''}])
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
  const [form,setForm]=useState({...initial, genres:initial.genres.join(', '), rating:initial.rating||''})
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
      const data = {...form, genres:form.genres.split(',').map(g=>g.trim()).filter(Boolean),
        year:Number(form.year),rating:Number(form.rating),
        episodes:series ? form.episodes.map(ep=>({...ep,season:Number(ep.season),episode:Number(ep.episode)})) : []}
      await commit('save',data)
    } catch(err) {setError(err.message)}
    finally {setBusy(false)}
  }
  const name = editing ? 'Edit title' : 'Add title'
  const needsLink = !(series && form.episodes.length) && !(editing && initial.trailer && form.trailer)
  return <Modal name={name} close={close} className="editor">
    <form onSubmit={save}>
      <div className="editor-head"><h2>{name}</h2></div>
      <div className="editor-fields">
        <div className="switch wide">
          <button type="button" aria-pressed={!series} onClick={()=>change('type','movie')}><Film size={18}/>Movie</button>
          <button type="button" aria-pressed={series} onClick={()=>change('type','series')}><TvMinimal size={18}/>Web Series</button>
        </div>
        <label className="wide">Title *<input maxLength="200" required placeholder={series?'Series title':'Movie title'} {...input('title')}/></label>
        <label>Year *<input type="number" min="1800" max="9999" required {...input('year')}/></label>
        <label>Rating out of 10<input type="number" step="0.1" min="0" max="10" placeholder="8.4" {...input('rating')}/></label>
        <label className="wide">Embed link or iframe {needsLink?'*':''}
          <textarea rows="2" maxLength="16000" required={needsLink} placeholder="Paste an HTTPS player URL or your complete iframe code" {...input('embed')}/>
          {series && <small>Use one player for the series, or add links for individual episodes below.</small>}
        </label>
        {series && <EpisodeEditor episodes={form.episodes} change={value=>change('episodes',value)}/>}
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
        <button type="submit" className="btn primary" disabled={busy}>{busy?'Saving…':editing?'Save changes':'Add title'}</button>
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

export default function Admin({go,titles,setTitles,notify}){
  const [auth,setAuth] = useState(null)
  const [query,setQuery] = useState('')
  const [editing,setEditing]=useState(null)
  const [deleting,setDeleting]=useState(null)
  useEffect(()=>{
    request('session').then(s=>setAuth(s.authenticated)).catch(()=>setAuth(false))
  },[])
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
          <div className={'availability ' + (playable(item)?'live':'')}>{playable(item)?(item.episodes.length?item.episodes.length + (item.episodes.length===1?' episode':' episodes'):'Player'):'Trailer only'}</div>
          <button className="icon" aria-label={'Edit '+item.title} title="Edit" onClick={()=>setEditing(item)}><Pencil size={18}/></button>
          <button className="icon remove" aria-label={'Delete '+item.title} title="Delete" onClick={()=>setDeleting(item)}><Trash2 size={18}/></button>
        </div>
      )}
      {!shown.length && <p className="no-results">{query?'No matching titles.':'Add your first title to start the catalog.'}</p>}
    </div>
    {editing && <Editor initial={editing} close={close} commit={commit}/>}
    {deleting && <DeleteTitle item={deleting} close={close} commit={commit}/>}
  </main>
}
