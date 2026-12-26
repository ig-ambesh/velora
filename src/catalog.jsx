import React, { useEffect, useState } from 'react'
import {ArrowRight, Bookmark, BookmarkCheck, ChevronRight, Clapperboard, Flame, Play, SearchX, TvMinimal} from 'lucide-react'
import {ImageArt, Select, Stars} from './common'
import {categories, typeName, byQuery, order} from './data'
import Feature from './Feature'

function Cards({items, library, open}) {
  return <div className="cards">{items.map(item=>{
    const saved = library.saved.includes(item.id)
    return <article className="card" key={item.id}>
      <button className="card-main" onClick={() => open(item)} aria-label={'View ' + item.title}>
        <div className="poster">
          <ImageArt item={item}/>
          <div className="poster-hover"><Play size={25} fill="white"/></div>
          <Stars rating={item.rating}/>
        </div>
        <div className="card-copy">
          <h3>{item.title}</h3><span>{item.year}<i/>{typeName(item)}</span>
        </div>
      </button>
      <button className="save" aria-pressed={saved} title={saved ? 'Remove from My List' : 'Add to My List'}
        aria-label={(saved ? 'Remove ' + item.title + ' from' : 'Add ' + item.title + ' to') + ' My List'}
        onClick={()=>library.toggle(item)}>{saved?<BookmarkCheck size={18}/>:<Bookmark size={18}/>}</button>
    </article>
  })}</div>
}

function Empty({page,go,filtered,reset}) {
  const list = page==='list' && !filtered
  const Icon = list ? Bookmark : SearchX
  return <div className="empty">
    <Icon size={42} strokeWidth={1.5}/>
    <h2>{list ? 'Your list is empty' : filtered ? 'No matching titles' : 'No titles yet'}</h2>
    <p>{list ? 'Use + My List on a movie or series to save it here.' : filtered ? 'Try a different title or change your filters.' : 'Add a movie or series in the admin panel to get started.'}</p>
    <button className="btn secondary" onClick={filtered ? reset : () => go(!list && !filtered ? 'admin' : '')}>
      {list ? 'Browse titles' : filtered ? 'Clear filters' : 'Admin Panel'}<ArrowRight size={17}/>
    </button>
  </div>
}

function Shelf({name, items, go, Icon, ...props}) {
  if(!items.length) return null
  return <section className="shelf">
    <div className="shelf-head">
      <h2><Icon size={27} className={'shelf-icon '+name}/>{categories[name]}</h2>
      <button onClick={()=>go(name)} aria-label={'View all ' + categories[name]}>View all <ChevronRight size={16}/></button>
    </div>
    <Cards items={items.slice(0,6)} {...props}/>
  </section>
}

export function collections(titles, saved) {
  const movies = titles.filter(item=>item.type==='movie')
  const series = titles.filter(item=>item.type==='series')
  const recent = titles.filter(item=>item.addedAt)
  const featured = titles.filter(item=>item.featured)
  const features = [...featured.filter(item=>recent.includes(item)), ...order(featured.filter(item=>!recent.includes(item)), ['dune','ramayana','batman','fallout','interstellar'])]
  const trending = order(titles,['deadpool','lastofus','oppenheimer','ramayana','shogun','batman','fallout','dune','severance','sinner','spiderman','stranger'])
  const list = saved.map(id=>titles.find(t=>t.id===id)).filter(Boolean)
  return {movies,series,list,trending:trending.slice(0,12),recent,features}
}

export function Home({titles, go, groups, ...props}) {
  const {features, recent, trending, movies, series} = groups
  if (!titles.length) return <main className="wrap browse"><Empty go={go}/></main>
  return <main>
    <Feature key={features[0]?.id} items={features.length ? features : titles.slice(0,5)} {...props}/>
    <div className="wrap shelves">
      <Shelf name="recent" Icon={Clapperboard} items={recent} go={go} {...props}/>
      <Shelf name="trending" Icon={Flame} items={trending} go={go} {...props}/>
      <Shelf name="movies" Icon={Clapperboard} items={order(movies,['dune','interstellar','blade','furiosa','inception','johnwick'])} go={go} {...props}/>
      <Shelf name="series" Icon={TvMinimal} items={order(series,['stranger','fallout','severance','arcane','andor','dark'])} go={go} {...props}/>
    </div>
  </main>
}

export function Browse({titles, groups, genres, page, go, query, onSearch, initialGenre, ...props}) {
  const [sort,setSort] = useState('Default order')
  const [type,setType] = useState('All types')
  const [genre,setGenre] = useState(initialGenre || 'All genres')
  useEffect(()=>setGenre(initialGenre || 'All genres'),[initialGenre])
  let results = page==='search' ? byQuery(titles,query) : groups[page] || titles
  const showType = !['movies','series'].includes(page)
  if(type!=='All types') results=results.filter(t=>typeName(t)===type)
  if(genre!=='All genres') results=results.filter(t=>t.genres.includes(genre))
  const compare = {
    'Newest first':(a,b)=>b.year-a.year, 'Highest rated':(a,b)=>b.rating-a.rating,
    'Title A–Z':(a,b)=>a.title.localeCompare(b.title)
  }
  if(compare[sort]) results=[...results].sort(compare[sort])
  const reset = () => {
    setSort('Default order');setType('All types');setGenre('All genres')
    if(page==='search') onSearch('')
    if(page==='genre') go('genre')
  }
  return <main className="wrap browse">
    <div className="browse-top">
      <h1>{page==='search' && query ? 'Results for “' + query + '”' : page==='genre' && initialGenre || categories[page]}</h1>
      <div className="filters">
        {showType && <Select label="Filter by type" value={type} onChange={setType} options={['All types','Movie','Web Series']}/>}
        <Select label="Filter by genre" value={genre} onChange={v=>page==='genre'?go('genre',v==='All genres'?'':v):setGenre(v)} options={['All genres',...genres]}/>
        <Select label="Sort titles" value={sort} onChange={setSort} options={['Default order',...Object.keys(compare)]}/>
      </div>
    </div>
    {results.length ? <Cards items={results} {...props}/> : <Empty page={page} go={go} filtered={!!(query || genre!=='All genres' || type!=='All types')} reset={reset}/>}
  </main>
}
