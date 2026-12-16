import { useState } from 'react'
import { artworkURL } from './browserArtwork'
import type { LibraryCard } from './catalog'
export function CardFace({card,name,art}:{card:LibraryCard|null;name:string;art:ReadonlySet<number>}) {
  const [failed,setFailed]=useState<string|null>(null)
  const source=card&&art.has(card.id)?artworkURL(card.id,import.meta.env.BASE_URL):null
  const frame=card?.frame || card?.type || 'unknown'
  const color=/spell/i.test(frame)?'spell':/trap/i.test(frame)?'trap':/fusion/i.test(frame)?'fusion':/synchro/i.test(frame)?'synchro':/xyz/i.test(frame)?'xyz':/link/i.test(frame)?'link':'monster'
  return <div className={`vb-face vb-${color}`} title={name}>
    {source && failed!==source ? <img src={source} alt={name} draggable={false} loading="lazy" decoding="async" onError={()=>setFailed(source)}/> : <><span>{card?.type ?? 'Unmatched card'}</span><strong>{name}</strong><small>{[card?.attribute,card?.race,card?.level!=null?`★ ${card.level}`:''].filter(Boolean).join(' · ')}</small></>}
  </div>
}
