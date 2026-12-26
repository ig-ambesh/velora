import React, { useEffect, useRef, useState } from 'react'
import {Bookmark, ChevronDown, Film, House, Menu, Search, ShieldCheck, Tv, X} from 'lucide-react'
import {Brand} from './common'
import {categories} from './data'

const links = [
  ['', House, 'Home'], ['movies', Film], ['series', Tv], ['list', Bookmark],
]
export default function Header({page, go, genres, query, onSearch}) {
  const [menu, setMenu] = useState('')
  const [scroll, setScroll] = useState(false)
  const search = useRef(null)
  const bar = useRef(null)
  const navigate = (...args) => {
    setMenu('')
    go(...args)
  }
  useEffect(() => {
    function key(e) {
      if (document.querySelector('dialog[open]')) return
      if (e.key === 'Escape') {
        setMenu('')
        if (document.activeElement === search.current) search.current.blur()
      }
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) {
        e.preventDefault()
        setMenu('search')
        search.current.focus()
      }
    }
    function outside(e) {
      if(!bar.current?.contains(e.target)) setMenu('')
    }
    const update = () => setScroll(window.scrollY > 20)
    update()
    window.addEventListener('scroll',update,{passive:true})
    window.addEventListener('keydown', key)
    window.addEventListener('pointerdown',outside)
    return () => {
      window.removeEventListener('scroll',update)
      window.removeEventListener('keydown',key)
      window.removeEventListener('pointerdown',outside)
    }
  }, [])
  const toggle = key => setMenu(menu === key ? '' : key)
  const navItem = ([link, Icon, name]) => <button key={link} className={page === link ? 'current' : ''} aria-current={page===link ? 'page' : undefined}
    onClick={()=>navigate(link)}><Icon size={18}/>{name || categories[link]}</button>
  const admin = <button onClick={() => navigate('admin')}><ShieldCheck size={18}/>Admin Panel</button>
  const genreMenu = <div className="genre-menu">{genres.map(g => <button onClick={() => navigate('genre',g)} key={g}>{g}</button>)}</div>
  return <header ref={bar} className={(scroll || page ? 'solid ' : '') + (menu === 'search' || page==='search' ? 'searching' : '')}>
    <div className="bar wrap">
      <button className="mobile-menu icon" aria-label="Menu" aria-expanded={menu==='nav'} onClick={()=>toggle('nav')}>
        {menu === 'nav' ? <X/> : <Menu/>}
      </button>
      <Brand onClick={()=>navigate('')}/>
      <nav>
        {links.slice(0,3).map(navItem)}
        <div className="dropdown">
          <button className={page==='genre' ? 'current' : ''} onClick={()=>toggle('genre')} aria-expanded={menu==='genre'}>Genres <ChevronDown size={15}/></button>
          {menu==='genre' && <div className="pop">{genreMenu}</div>}
        </div>
        {navItem(links[3])}
      </nav>
      <div className="bar-tools">
        <button className="mobile-find icon" aria-label="Search" onClick={()=>{setMenu('search');requestAnimationFrame(()=>search.current.focus())}}><Search/></button>
        <div className="find">
          <Search size={19}/>
          <input ref={search} type="text" inputMode="search" autoComplete="off" placeholder="Search movies, series..." aria-label="Search movies and series"
            value={query} onFocus={()=>setMenu('search')}
            onChange={e=>onSearch(e.target.value)} onKeyDown={e=>{
              if(e.key==='Enter') {
                if(page!=='search') onSearch(query)
                e.target.blur()
              }
            }}/>
          {query || menu==='search' || page==='search'
            ? <button className="icon" aria-label="Close search" onClick={()=>{setMenu('');if(page==='search') navigate('')}}><X size={18}/></button>
            : <kbd>/</kbd>}
        </div>
        <div className="dropdown account">
          <button className="profile" aria-label="Profile and admin menu" title="Profile and admin menu" aria-expanded={menu==='profile'} onClick={()=>toggle('profile')}>
            <img src="/avatar.svg" alt=""/><ChevronDown size={16}/>
          </button>
          {menu==='profile' && <div className="pop profile-links">
            {navItem(links[3])}
            {admin}
          </div>}
        </div>
      </div>
    </div>
    {menu==='nav' && <div className="pop nav-menu">
      {links.map(navItem)}{admin}<h4>Genres</h4>{genreMenu}
    </div>}
  </header>
}
