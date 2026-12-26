import React, {useEffect, useRef, useState} from 'react'
import {ChevronLeft, ChevronRight, Film, Layers, LoaderCircle, Pencil, Search, TvMinimal, X} from 'lucide-react'
import {ImageArt, Modal} from './common'
import {request, typeName} from './data'
import './tmdb-picker.css'

const filters = [
  ['all', 'All', Layers],
  ['movie', 'Movies', Film],
  ['series', 'Web Series', TvMinimal],
]

export default function TmdbPicker({titles, close, select}) {
  const [query, setQuery] = useState('')
  const [type, setType] = useState('all')
  const [page, setPage] = useState(1)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [chosen, setChosen] = useState(null)
  const [detailError, setDetailError] = useState('')
  const input = useRef(null)
  const results = useRef(null)
  const q = query.trim()
  const prompt = !q && type === 'all'

  useEffect(() => { input.current.focus() }, [])
  useEffect(() => {
    setError('')
    setDetailError('')
    setData(null)
    results.current.scrollTop = 0
    if (prompt) return
    let current = true
    const timer = setTimeout(async () => {
      try {
        const path = q
          ? 'tmdb/search?' + new URLSearchParams({q, type, page})
          : 'tmdb/browse?' + new URLSearchParams({type, page, category:'popular'})
        const response = await request(path)
        if (current) setData(response)
      } catch (err) {
        if (current) setError(err.message)
      }
    }, q && page === 1 ? 300 : 0)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [q, type, page, retry, prompt])

  useEffect(() => {
    if (!chosen) return
    let current = true
    const params = new URLSearchParams({type:chosen.type, id:chosen.tmdb.id, episodes:1})
    request('tmdb/details?' + params).then(item => {
      if (current) select(item)
    }).catch(err => {
      if (current) {
        setDetailError(err.message)
        setChosen(null)
      }
    })
    return () => { current = false }
  }, [chosen, select])

  function search(value) {
    setPage(1)
    setQuery(value)
  }
  return <Modal name="Import from TMDB" close={close} className="tmdb-picker">
    <div className="tmdb-head">
      <h2>Import from TMDB</h2>
      <div className="find">
        <Search size={19}/>
        <input ref={input} aria-label="Search TMDB" placeholder="Search by title or IMDb ID" value={query}
          autoComplete="off" disabled={!!chosen} onChange={e=>search(e.target.value)}/>
        {query && <button className="icon" disabled={!!chosen} aria-label="Clear search"
          onClick={()=>{search(''); input.current.focus()}}><X size={17}/></button>}
      </div>
      <div className="switch" role="group" aria-label="Title type">
        {filters.map(([value,label,Icon])=>
          <button key={value} disabled={!!chosen} aria-pressed={type===value}
            onClick={()=>{setType(value); setPage(1)}}><Icon size={17}/>{label}</button>
        )}
      </div>
    </div>
    <div className="tmdb-results" ref={results}>
      {prompt ? <p className="tmdb-status">Search for a title, or choose Movies or Web Series to browse popular picks.</p>
        : error ? <div className="tmdb-status">
            <p role="alert" className="error">{error}</p>
            <button className="btn secondary" onClick={()=>setRetry(n=>n+1)}>Try again</button>
          </div>
        : !data ? <p className="tmdb-status" role="status"><LoaderCircle className="spin"/>Loading titles…</p>
        : !data.results.length ? <p className="tmdb-status" role="status">No matches. Try another title or filter.</p>
        : <>
          <p className="tmdb-label" role="status">
            {q ? data.totalResults.toLocaleString() + (data.totalResults===1 ? ' result' : ' results')
              : type==='movie' ? 'Popular movies' : 'Popular web series'}
          </p>
          <div className="tmdb-grid">
            {data.results.map(item=>{
              const existing = titles.find(t=>t.type===item.type && t.tmdb?.id===item.tmdb.id)
              return <button className="tmdb-result" key={item.type + item.tmdb.id} disabled={!!chosen}
                onClick={()=>{setDetailError(''); existing ? select(existing) : setChosen(item)}}>
                <ImageArt className="thumb" item={item}/>
                <span className="tmdb-info">
                  <strong>{item.title}</strong>
                  <span>{typeName(item)}{item.year ? ' · ' + item.year : ''}</span>
                  {existing && <small><Pencil size={12}/> Edit in catalog</small>}
                </span>
                {chosen===item ? <LoaderCircle className="spin" size={18}/> : <ChevronRight size={18}/>}
              </button>
            })}
          </div>
        </>}
    </div>
    {chosen || detailError || data?.totalPages>1 ? <div className="tmdb-foot">
      {chosen ? <span role="status"><LoaderCircle className="spin" size={18}/> Loading title details…</span>
        : <>
          {detailError && <p className="error" role="alert">{detailError}</p>}
          {data?.totalPages>1 && <div className="tmdb-pager">
            <button className="round" aria-label="Previous page" disabled={page===1} onClick={()=>setPage(page-1)}><ChevronLeft size={18}/></button>
            Page {page} of {data.totalPages.toLocaleString()}
            <button className="round" aria-label="Next page" disabled={page>=data.totalPages} onClick={()=>setPage(page+1)}><ChevronRight size={18}/></button>
          </div>}
        </>}
    </div> : null}
  </Modal>
}
