import { useState } from 'react'
import type { LibraryCard } from './catalog'
export function CardFace({card,name,art}:{card:LibraryCard|null;name:string;art:ReadonlySet<number>}) {
  const [failed,setFailed]=useState(false)
  const frame=card?.frame || card?.type || 'unknown'
  const color=/spell/i.test(frame)?'spell':/trap/i.test(frame)?'trap':/fusion/i.test(frame)?'fusion':/synchro/i.test(frame)?'synchro':/xyz/i.test(frame)?'xyz':/link/i.test(frame)?'link':'monster'
  return <div className={`vb-face vb-${color}`} title={name}>
    {card && art.has(card.id) && !failed ? <img src={`${import.meta.env.BASE_URL}card-art.local/${card.id}.jpg`} alt={name} draggable={false} loading="lazy" onError={()=>setFailed(true)}/> : <><span>{card?.type ?? 'Unmatched card'}</span><strong>{name}</strong><small>{[card?.attribute,card?.race,card?.level!=null?`★ ${card.level}`:''].filter(Boolean).join(' · ')}</small></>}
  </div>
}
