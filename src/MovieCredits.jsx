import React, { useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react'
import { Select } from './common'
import './credits.css'

function shortDate(value) {
  if (!value || Number.isNaN(Date.parse(value))) return ''
  return new Date(value).toLocaleDateString('en-US', { dateStyle: 'medium', timeZone: 'UTC' })
}

function Portrait({person}) {
  const [failed, setFailed] = useState(false)
  const initials = person.name.split(' ').map(word => word[0]).slice(0, 2).join('')
  return <span className="cast-photo" aria-hidden="true">
    {person.photo && !failed
      ? <img loading="lazy" alt="" src={person.photo} onError={() => setFailed(true)}/>
      : initials}
  </span>
}

export function Credits({item}) {
  const data = item.tmdb
  if (!data) return null
  const series = item.type === 'series'
  const cast = data.cast || []
  const facts = [
    [series ? 'Created by' : 'Directed by', data.creators?.join(', ')],
    [series ? 'First aired' : 'Release date', shortDate(data.releaseDate)],
    ['Original language', data.language],
  ].filter(([,value]) => value)

  return <div className="title-credits">
    {facts.length > 0 && <dl className="title-facts">
      {facts.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>}
    <div className="cast-heading">
      {cast.length > 0 && <h3>Cast</h3>}
      {data.id && <a href={`https://www.themoviedb.org/${series ? 'tv' : 'movie'}/${data.id}`}
        target="_blank" rel="noopener noreferrer">View on TMDB <ExternalLink size={14}/></a>}
    </div>
    {cast.length > 0 && <ul className="cast-strip" aria-label="Cast" tabIndex={0}>
      {cast.map((person,i) => <li key={person.name + i}>
        <Portrait person={person}/>
        <b>{person.name}</b>
        {person.character && <span>{person.character}</span>}
      </li>)}
    </ul>}
  </div>
}

const pageSize = 5

export function SeasonGuide({item}) {
  const seasons = item.tmdb?.seasons?.filter(s => s.episodes?.length) || []
  const [number, setNumber] = useState(null)
  const [page, setPage] = useState(0)
  if (!seasons.length) return null
  const season = seasons.find(s => s.season === number) || seasons.find(s => s.season > 0) || seasons[0]
  const label = s => s.season === 0 ? 'Specials' : 'Season ' + s.season
  const start = page * pageSize
  const total = season.episodes.length
  const visible = season.episodes.slice(start, start + pageSize)

  return <section className="episodes season-guide">
    <div className="episode-head">
      <h3>Episode guide</h3>
      <Select label="Episode guide season" options={seasons.map(label)} value={label(season)} onChange={value => {
        setNumber(seasons.find(s => label(s) === value).season)
        setPage(0)
      }}/>
    </div>
    {visible.map(ep => <details key={season.season + '-' + ep.episode} className="guide-entry">
      <summary>
        {ep.still && <img src={ep.still} loading="lazy" alt="" onError={e => e.currentTarget.removeAttribute('src')}/>}
        <span>
          {['Episode ' + ep.episode, ep.duration, shortDate(ep.airDate)].filter(Boolean).join(' · ')}
          {ep.title && <b>{ep.title}</b>}
        </span>
        <ChevronDown size={18}/>
      </summary>
      <p>{ep.description || 'No synopsis available.'}</p>
    </details>)}
    {total > pageSize && <div className="guide-pages">
      <button type="button" className="round" aria-label="Previous episodes" disabled={!page}
        onClick={() => setPage(page - 1)}><ChevronLeft size={17}/></button>
      <span aria-live="polite">{start + 1}–{start + visible.length} of {total}</span>
      <button type="button" className="round" aria-label="Next episodes" disabled={start + pageSize >= total}
        onClick={() => setPage(page + 1)}><ChevronRight size={17}/></button>
    </div>}
  </section>
}
