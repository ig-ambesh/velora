import React, { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Film, Plus, Star, X } from 'lucide-react'

export function Brand({onClick}) {
  return <button type="button" className="brand" onClick={onClick} aria-label="Velora home">
    <img src="/velora.svg" alt="" width="39" height="39"/>Velora
  </button>
}

export function ImageArt({item, wide = false, priority = false, className = ''}) {
  const [failed, setFailed] = useState('')
  const source = wide ? item.backdrop || item.poster : item.poster || item.backdrop
  if (!source || source === failed)
    return <div className={'fallback-art ' + className}>
      <Film size={34}/>{!wide && <span>{item.title}</span>}
    </div>
  return <img src={source} alt="" className={className} onError={() => setFailed(source)}
    loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : 'auto'}/>
}

export function Stars({rating}) {
  if (!rating) return null
  return <span className="rating" aria-label={rating + ' out of 10'}>
    <Star size={17} strokeWidth="1.8" fill="currentColor"/>{rating.toFixed(1)}
  </span>
}

export function Meta({item}) {
  return <div className="meta">
    <Stars rating={item.rating}/><span>{item.year}</span>
    {item.duration && <span>{item.duration}</span>}
    {item.genres.length > 0 && <span>{item.genres.slice(0,3).join(', ')}</span>}
  </div>
}

export function ListButton({item, library}) {
  const saved = library.saved.includes(item.id)
  return <button className="btn secondary" aria-pressed={saved} onClick={() => library.toggle(item)}>
    {saved ? <Check size={21}/> : <Plus size={22}/>}My List
  </button>
}

export function Select({value, options, label, onChange}) {
  return <label className="select">
    <select value={value} onChange={e => onChange(e.target.value)} aria-label={label}>
      {options.map(o => <option key={o} value={o}>{o}</option>)}
    </select>
    <ChevronDown size={16}/>
  </label>
}

export function Modal({name, className='', close, children}) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    el.showModal()
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      el.close()
      document.body.style.overflow = previous
    }
  }, [])
  return <dialog ref={ref} className={className} aria-label={name} onCancel={e => {e.preventDefault();close()}}
    onClick={e => { if (e.target === ref.current) close() }}>
    <div className="dialog-inner">
      <button className="round close" aria-label="Close" onClick={close}><X size={20}/></button>
      {children}
    </div>
  </dialog>
}
