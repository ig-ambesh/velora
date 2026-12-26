import React, {useCallback, useEffect, useRef, useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Check, LoaderCircle, ShieldCheck} from 'lucide-react'
import {Brand} from './common'
import {categories, loadList, request} from './data'
import Header from './Header'
import Player from './Player'
import {collections, Browse, Home} from './catalog'
import Admin from './Admin'
import './styles.css'
import './admin.css'

function readPage(){
  const page = window.location.pathname.split('/')[1]
  const params = new URLSearchParams(window.location.search)
  return {
    page: Object.hasOwn(categories,page) ? page : '',
    query: params.get('q') || '',
    initialGenre:params.get('genre') || '',
    titleId:params.get('title'),
  }
}

function App(){
  const [route,setRoute] = useState(readPage)
  const [titles,setTitles] = useState(null)
  const [loadError,setLoadError] = useState(false)
  const [saved,setSaved] = useState(loadList)
  const [message,setMessage] = useState('')
  const hide = useRef()
  const {page} = route
  const current = route.titleId && titles?.find(t=>t.id===route.titleId)
  const notify = text => {
    clearTimeout(hide.current)
    setMessage(text)
    hide.current = setTimeout(()=>setMessage(''),2500)
  }
  const toggle = item => {
    const adding = !saved.includes(item.id)
    const next = adding ? [item.id,...saved] : saved.filter(x=>x!==item.id)
    setSaved(next)
    try {
      localStorage.setItem('velora-list',JSON.stringify(next))
      notify(adding ? 'Added to My List' : 'Removed from My List')
    } catch {notify('List saved for this visit only')}
  }
  const reload = useCallback(async () => {
    try {
      setTitles(await request('titles'))
      setLoadError(false)
    } catch {setLoadError(true)}
  },[])
  useEffect(() => {
    reload()
    const back = () => setRoute(readPage())
    const updateList = () => setSaved(loadList())
    window.addEventListener('popstate',back)
    window.addEventListener('storage',updateList)
    window.addEventListener('focus',reload)
    return () => {
      window.removeEventListener('popstate',back)
      window.removeEventListener('storage',updateList)
      window.removeEventListener('focus',reload)
    }
  },[reload])
  useEffect(() => {
    document.title = current ? current.title + ' • Velora' : page ? categories[page] + ' • Velora' : 'Velora • Movies & Web Series'
  }, [page,current])
  const go = (next='', value='') => {
    const url = '/' + next + (value ? (next==='genre'?'?genre=':'?q=') + encodeURIComponent(value) : '')
    if(next===page && next==='search') history.replaceState(null,'',url)
    else if (url!==location.pathname+location.search) history.pushState(null,'',url)
    setRoute(readPage())
    window.scrollTo(0,0)
  }
  function open(item, play=false) {
    const next = new URL(location.href)
    next.searchParams.set('title', item.id)
    history.pushState({fromLibrary:true,play},'',next)
    setRoute(readPage())
  }
  function close() {
    if(history.state?.fromLibrary) return history.back()
    const next = new URL(location.href)
    next.searchParams.delete('title')
    history.replaceState(null,'',next)
    setRoute(readPage())
  }
  const genres = [...new Set(titles?.flatMap(t=>t.genres))].sort()
  const library = {saved,toggle}
  const shared = {titles, library, go, open, groups:collections(titles||[],saved)}
  const onSearch = q => go('search',q)
  return <>
    <Header {...route} go={go} genres={genres} onSearch={onSearch}/>
    {!titles ?
      <main className="waiting">{loadError ? <><p>Couldn’t load your library.</p>
        <button className="btn secondary" onClick={reload}>Try again</button></> : <LoaderCircle className="spin" aria-label="Loading titles"/>}</main>
      : page==='admin' ? <Admin go={go} titles={titles} setTitles={setTitles} notify={notify}/>
      : page ? <Browse key={page} {...route} {...shared} genres={genres} onSearch={onSearch}/>
      : <Home {...shared}/>}
    <footer className="wrap">
      <Brand onClick={()=>go('')}/>
      <div className="attribution">
        <a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer">
          <img src="/tmdb.svg" alt="TMDB" width="96" height="13"/>
        </a>
        <span>This product uses the TMDB API but is not endorsed or certified by TMDB.</span>
      </div>
      <button className="admin-link" onClick={()=>go('admin')}><ShieldCheck size={17}/> Admin Panel</button>
    </footer>
    {current && <Player key={current.id} item={current} play={history.state?.play} library={library} close={close}/>}
    {message && <div className="toast" role="status"><Check size={18}/>{message}</div>}
  </>
}

createRoot(document.getElementById('root')).render(<App/>)
