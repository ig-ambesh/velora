import React, { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Info, Play } from 'lucide-react'
import {ImageArt, ListButton, Meta} from './common'
import {playable} from './data'

const artworks = {dune:'Dune: Part Two', ramayana:'Ramayana: Rise of a Legend', batman:'The Batman', fallout:'Fallout', interstellar:'Interstellar'}

function FilmTitle({item}) {
  if (artworks[item.id] !== item.title) return <h1 className="feature-text">{item.title}</h1>
  return <h1 className={'feature-title ' + item.id + '-title'}>
    <span className="sr">{item.title}</span>
    {item.id === 'dune'
      ? <svg viewBox="0 0 432 117" fill="none" aria-hidden="true" style={{overflow:'visible'}}>
        <defs>
          <radialGradient id="sunlight">
            <stop stopColor="#fffbd2"/><stop offset=".25" stopColor="#ffb45b" stopOpacity=".7"/>
            <stop offset="1" stopColor="#fb772c" stopOpacity="0"/>
          </radialGradient>
        </defs>
        <path d="M1 4h31a30 30 0 0 1 0 60H1 M126 1v33a30 30 0 0 0 60 0V1 M247 67V34a30 30 0 0 1 60 0v33 M431 4h-31a30 30 0 0 0 0 60h31" stroke="currentColor" strokeWidth="6.7"/>
        <ellipse cx="403" cy="34" rx="82" ry="1.4" fill="url(#sunlight)"/>
        <ellipse cx="403" cy="34" rx="15" ry="10" fill="url(#sunlight)"/>
        <circle cx="403" cy="34" r="2.7" fill="#fffde4"/>
        <text x="222" y="113" textAnchor="middle" fill="currentColor" fontSize="17" fontWeight="540" letterSpacing="13">PART TWO</text>
      </svg>
      : <img alt="" src={'/art/' + item.id + '-title.webp'}/>}
  </h1>
}

export function PlayButton({item, onClick, children}) {
  return <button className="btn primary" onClick={onClick}>
    <Play fill="currentColor" strokeWidth={1.5} size={20}/>
    {children || (playable(item) ? 'Watch Now' : 'Watch Trailer')}
  </button>
}

export default function Feature({items, library, open}) {
  const [index, setIndex] = useState(0)
  const active = index % items.length
  const item = items[active]
  const touch = useRef(null)
  if (!item) return null
  const slide = n => setIndex((active + n + items.length) % items.length)
  return <section className="feature" aria-roledescription="carousel" aria-label="Featured picks"
    onTouchStart={e=> {touch.current = e.touches[0]}}
    onTouchEnd={e=> {
      if(!touch.current || items.length < 2) return
      const dx = e.changedTouches[0].clientX - touch.current.clientX
      const dy = e.changedTouches[0].clientY - touch.current.clientY
      if(Math.abs(dx) > 55 && Math.abs(dx) > 1.5 * Math.abs(dy)) slide(dx > 0 ? -1 : 1)
      touch.current = null
    }}>
    <div className={'feature-visual feature-' + item.id} key={item.id}>
      <ImageArt item={item} priority wide/>
    </div>
    <div className="feature-inner wrap">
      <div className="feature-copy" aria-live="polite" key={item.id}>
        <FilmTitle item={item}/>
        <Meta item={item}/>
        {item.description && <p className="synopsis">{item.description}</p>}
        <div className="actions">
          {playable(item) || item.trailer
            ? <PlayButton item={item} onClick={() => open(item,true)}/>
            : <button className="btn primary" onClick={()=>open(item)}><Info size={19}/>More info</button>}
          <ListButton item={item} library={library}/>
          {(playable(item) || item.trailer) && <button className="round info" title="More info" aria-label={'More info about ' + item.title} onClick={()=>open(item)}><Info size={22}/></button>}
        </div>
      </div>
      {items.length > 1 &&
        <div className="slider">
          <button className="round" aria-label="Previous feature" onClick={() => slide(-1)}><ChevronLeft/></button>
          <div className="dots">{items.map((entry, n) =>
            <button key={entry.id} aria-label={'Feature ' + entry.title} aria-current={n === active}
              onClick={() => setIndex(n)}><span/></button>
          )}</div>
          <button className="round" aria-label="Next feature" onClick={() => slide(1)}><ChevronRight/></button>
        </div>}
    </div>
  </section>
}
