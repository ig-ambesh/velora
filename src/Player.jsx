import React, { useState, useEffect, useRef } from 'react'
import {ArrowLeft, Clapperboard, ExternalLink, Play} from 'lucide-react'
import {ImageArt, ListButton, Meta, Modal, Select} from './common'
import {PlayButton} from './Feature'
import {playable} from './data'
import {Credits, SeasonGuide} from './MovieCredits'

export default function Player({item, play, close, library}) {
  const {embed, episodes, trailer} = item
  const seasons = [...new Set(episodes.map(ep => ep.season))]
  const [season, setSeason] = useState(seasons[0])
  const [source, setSource] = useState(play ? embed || episodes[0]?.embed || trailer : '')
  const [episode, setEpisode] = useState(play && !embed ? episodes[0] : null)
  const playerHead = useRef(null)
  useEffect(()=>{
    if (source) playerHead.current?.closest('dialog')?.scrollTo(0,0)
  },[source,episode])
  const isTrailer = source && source === trailer
  const playEpisode = ep => {
    setSource(ep.embed)
    setEpisode(ep)
    setSeason(ep.season)
  }
  const start = () => {
    if(!embed && episodes.length) playEpisode(episodes[0])
    else setSource(embed || trailer)
  }
  const playing = source && (!isTrailer || !playable(item))
  return <Modal className={'player' + (source ? ' watching' : '')} name={item.title} close={close}>
    {source ?
      <>
        <div className="player-head" ref={playerHead}><button className="round" aria-label="Back to details" onClick={() => {setSource('');setEpisode(null)}}><ArrowLeft size={20}/></button>
          <strong>{item.title}</strong>{isTrailer && <span>Trailer</span>}
        </div>
        <div className="stream">
          <iframe title={item.title + (isTrailer ? ' trailer' : ' player')} key={source}
            src={source} width="560" height="315" allowFullScreen loading="lazy"
            sandbox="allow-scripts allow-same-origin allow-presentation"
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write"
            referrerPolicy="origin-when-cross-origin"/>
        </div>
        <div className="player-foot">
          {episode && <span>S{episode.season} E{episode.episode} · {episode.title}</span>}
          <a target="_blank" rel="noopener noreferrer" href={isTrailer && source.startsWith('https://www.youtube.com/embed/') ? source.replace('/embed/', '/watch?v=') : source}>
            Open on {new URL(source).hostname.replace(/^www\./,'')} <ExternalLink size={14}/></a>
        </div>
      </> :
      <div className="details-art"><ImageArt item={item} wide priority/></div>
    }
    {!playing && <div className="details">
      {!source && <><h2>{item.title}</h2><Meta item={item}/></>}
      <div className="actions">
        {(playable(item) || trailer) && <PlayButton item={item} onClick={start}/>}
        <ListButton item={item} library={library}/>
        {!playable(item) && !trailer && <span className="not-streaming">No stream available yet</span>}
        {trailer && playable(item) && !isTrailer && <button className="btn secondary" onClick={() => setSource(trailer)}><Clapperboard size={18}/>Trailer</button>}
      </div>
      {item.description && <p>{item.description}</p>}
      {!source && <Credits item={item}/>}
    </div>}
    {episodes.length > 0 && <div className="episodes">
      <div className="episode-head">
        <h3>Watch episodes</h3>
        <Select label="Select season" value={'Season ' + season} options={seasons.map(s => 'Season ' + s)}
          onChange={val => setSeason(Number(val.split(' ')[1]))}/>
      </div>
      {episodes.filter(ep => ep.season === season).map(ep =>
        <button key={ep.episode} className="episode" aria-current={ep.season===episode?.season && ep.episode===episode?.episode} onClick={() => playEpisode(ep)}>
          <span>{String(ep.episode).padStart(2, '0')}</span><b>{ep.title}</b><Play size={18} fill="currentColor"/>
        </button>)}
    </div>}
    {!source && <SeasonGuide item={item}/>}
  </Modal>
}
