import { useEffect, useState } from 'react'
import type { Deck } from '../model/deck'
import { deckSize, extraDeckSize } from '../model/deck'
import { parseLibrary, searchLibrary } from './catalog'
import type { LibraryCard, LibrarySnapshot } from './catalog'
import { changeLibraryQuantity, changeExtraQuantity, extraDeckEligible, extraQuantityFor, indexLibrary, lookupLibrary, mainDeckEligible, quantityFor } from './deckBridge'
import './visual.css'

function CardFace({card,name,art}:{card:LibraryCard|null;name:string;art:ReadonlySet<number>}) {
  const [failed,setFailed]=useState(false)
  const frame=card?.frame || card?.type || 'unknown'
  const color=/spell/i.test(frame)?'spell':/trap/i.test(frame)?'trap':/fusion/i.test(frame)?'fusion':/synchro/i.test(frame)?'synchro':/xyz/i.test(frame)?'xyz':/link/i.test(frame)?'link':'monster'
  return <div className={`vb-face vb-${color}`} title={name}>
    {card && art.has(card.id) && !failed ? <img src={`${import.meta.env.BASE_URL}card-art.local/${card.id}.jpg`} alt={name} loading="lazy" onError={()=>setFailed(true)}/> : <><span>{card?.type ?? 'Unmatched card'}</span><strong>{name}</strong><small>{[card?.attribute,card?.race,card?.level!=null?`★ ${card.level}`:''].filter(Boolean).join(' · ')}</small></>}
  </div>
}
export function VisualBuilder({deck,onChange,onAssign,onImport,onAnalyze,onOptimize}:{deck:Deck;onChange:(deck:Deck)=>void;onAssign:(index:number)=>void;onImport:()=>void;onAnalyze:()=>void;onOptimize:()=>void}) {
  const [snapshot,setSnapshot]=useState<LibrarySnapshot|null>(null)
  const [error,setError]=useState('')
  const [art,setArt]=useState<number[]>([])
  const [query,setQuery]=useState('')
  const [type,setType]=useState('')
  const [attribute,setAttribute]=useState('')
  const [effects,setEffects]=useState(false)
  const [page,setPage]=useState(0)
  const [selected,setSelected]=useState('')
  useEffect(()=>{
    const controller=new AbortController()
    async function load(){
      try {
        const response=await fetch(`${import.meta.env.BASE_URL}card-library.local.json`,{signal:controller.signal})
        if(!response.ok)throw new Error(`HTTP ${response.status}`)
        const result=parseLibrary(await response.json())
        if(!controller.signal.aborted)setSnapshot(result)
      } catch(e){if(!controller.signal.aborted)setError(`Library unavailable. Run node scripts/fetch-card-library.mjs, then reload. ${String(e)}`)}
      try {
        const response=await fetch(`${import.meta.env.BASE_URL}card-art.local/manifest.json`,{signal:controller.signal})
        if(response.ok){const value:unknown=await response.json();if(Array.isArray(value)&&value.every(x=>Number.isSafeInteger(x))&&!controller.signal.aborted)setArt(value)}
      }catch{/* Artwork cache is optional. */}
    }
    void load();return()=>controller.abort()
  },[])
  const cards=snapshot?.cards??[]
  const index=indexLibrary(cards)
  const artSet=new Set(art)
  const types=[...new Set(cards.map(c=>c.type))].sort()
  const attributes=[...new Set(cards.map(c=>c.attribute).filter(Boolean))].sort()
  const matches=searchLibrary(cards,{query,type,attribute,effectText:effects})
  const pageSize=24,pages=Math.max(1,Math.ceil(matches.length/pageSize))
  const active=deck.cards.map((c,i)=>({c,i,record:lookupLibrary(index,c.name)})).filter(x=>x.c.quantity>0)
  const selectedRecord=lookupLibrary(index,selected)
  const selectedIndex=deck.cards.findIndex(c=>c.name.trim().toLowerCase()===selected.trim().toLowerCase())
  const count=selectedRecord?quantityFor(deck,selectedRecord):deck.cards[selectedIndex]?.quantity??0
  const size=deckSize(deck)
  const extraSize=extraDeckSize(deck)
  const selectedExtra=selectedRecord ? extraDeckEligible(selectedRecord) : extraQuantityFor(deck,selected)>0
  const extraCount=extraQuantityFor(deck,selected)
  function changeExtra(name:string,delta:1|-1){
    try{onChange(changeExtraQuantity(deck,name,delta));setError('');setSelected(name)}catch(e){setError(String(e))}
  }
  function add(card:LibraryCard){if(extraDeckEligible(card))changeExtra(card.name,1);else change(card,1)}
  function canAdd(card:LibraryCard){return lookupLibrary(index,card.name)?.id===card.id && (extraDeckEligible(card) ? extraSize<15&&extraQuantityFor(deck,card.name)<3&&quantityFor(deck,card)===0 : mainDeckEligible(card)&&size<60&&quantityFor(deck,card)<3&&extraQuantityFor(deck,card.name)===0)}
  function change(card:LibraryCard,delta:1|-1){
    try{onChange(changeLibraryQuantity(deck,card,delta));setError('');setSelected(card.name)}catch(e){setError(String(e))}
  }
  function removeUnknown(i:number){onChange({...deck,cards:deck.cards.map((c,j)=>j===i?{...c,quantity:Math.max(0,c.quantity-1)}:c)})}
  return <div className="vb">
    <div className="vb-toolbar panel"><div><h2>Visual deck builder</h2><p className="muted">Select a card to inspect it. Use + and − to change the actual saved deck.</p></div><div className="actions wrap"><button onClick={onImport}>Import / assignments</button><button onClick={onAnalyze}>Analyze</button><button onClick={onOptimize}>Optimize</button></div></div>
    {error&&<p className="notice error" role="alert">{error}</p>}
    <div className="vb-layout">
      <section className="panel vb-deck"><div className="vb-heading"><h2>Main Deck <small>{size} / 40–60</small></h2><span className="muted">{active.length} names</span></div>
      <div className="vb-deck-grid">{active.flatMap(({c,i,record})=>Array.from({length:c.quantity},(_,copy)=><div key={`${i}:${copy}`} className={`vb-tile ${selected===c.name?'vb-selected':''}`}><button className="vb-face-button" onClick={()=>setSelected(c.name)}><CardFace key={record?.id??c.name} card={record} name={c.name} art={artSet}/></button><div className="vb-controls"><button aria-label={`Remove a copy of ${c.name}`} onClick={()=>record&&mainDeckEligible(record)?change(record,-1):removeUnknown(i)}>−</button><button aria-label={`Edit assignments for ${c.name}`} onClick={()=>onAssign(i)}>Edit</button></div></div>))}</div>
      {!active.length&&<p className="empty">Your deck is empty. Search the library and add a card, or import an existing deck.</p>}
      {active.some(x=>!x.record)&&snapshot&&<p className="muted">Unmatched card names are retained, not guessed. Edit their names in assignments if needed.</p>}
      <div className="vb-heading vb-extra-heading"><h2>Extra Deck <small>{extraSize} / 15</small></h2><span className="muted">Not drawn in opening hands</span></div>
      <div className="vb-deck-grid">{(deck.extraDeck??[]).flatMap(c=>Array.from({length:c.quantity},(_,copy)=><div key={`${c.name}:${copy}`} className={`vb-tile ${selected===c.name?'vb-selected':''}`}><button className="vb-face-button" onClick={()=>setSelected(c.name)}><CardFace key={c.name} card={lookupLibrary(index,c.name)} name={c.name} art={artSet}/></button><div className="vb-controls"><button aria-label={`Remove Extra Deck copy of ${c.name}`} onClick={()=>changeExtra(c.name,-1)}>−</button></div></div>))}</div>
      {!extraSize&&<p className="empty">Add Fusion, Synchro, Xyz or Link monsters from the library.</p>}
      <details className="vb-candidates"><summary>Zero-copy candidates ({deck.cards.filter(c=>c.quantity===0).length})</summary><p className="muted">Removed names retain their assignments for reuse and optimization.</p>{deck.cards.map((c,i)=>({c,i})).filter(x=>x.c.quantity===0).map(({c,i})=><div className="vb-candidate" key={i}><span>{c.name}</span><button onClick={()=>onAssign(i)}>Edit</button></div>)}</details>
      </section>
      <section className="panel vb-library"><div className="vb-heading"><h2>Card library</h2><span className="muted">{snapshot?`${cards.length.toLocaleString()} records`:'Loading…'}</span></div>
        <label>Search<input placeholder="Name, archetype, passcode…" value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}}/></label>
        <div className="vb-filters"><label>Type<select value={type} onChange={e=>{setType(e.target.value);setPage(0)}}><option value="">All</option>{types.map(t=><option key={t}>{t}</option>)}</select></label><label>Attribute<select value={attribute} onChange={e=>{setAttribute(e.target.value);setPage(0)}}><option value="">All</option>{attributes.map(a=><option key={a}>{a}</option>)}</select></label></div>
        <label className="vb-check"><input type="checkbox" checked={effects} onChange={e=>{setEffects(e.target.checked);setPage(0)}}/> Include effect text</label>
        <div className="vb-heading"><span>{matches.length.toLocaleString()} results</span><small>Page {page+1} / {pages}</small></div>
        <div className="vb-library-grid">{matches.slice(page*pageSize,(page+1)*pageSize).map(c=>{const q=extraDeckEligible(c)?extraQuantityFor(deck,c.name):quantityFor(deck,c);return <div key={c.id} className={`vb-tile ${selected===c.name?'vb-selected':''}`}><button className="vb-face-button" onClick={()=>setSelected(c.name)}><CardFace key={c.id} card={c} name={c.name} art={artSet}/></button><div className="vb-controls"><button aria-label={`Add ${c.name}`} disabled={!canAdd(c)} onClick={()=>add(c)}>+</button><span>{q}/3</span></div></div>})}</div>
        <div className="actions vb-pages"><button disabled={!page} onClick={()=>setPage(p=>p-1)}>Previous</button><button disabled={page+1>=pages} onClick={()=>setPage(p=>p+1)}>Next</button></div>
      </section>
      <aside className="panel vb-inspector"><h2>Card inspector</h2>{selected?<><CardFace key={selected} card={selectedRecord} name={selected} art={artSet}/><h3>{selected}</h3><div className="actions wrap"><button disabled={!selectedRecord||!canAdd(selectedRecord)} onClick={()=>selectedRecord&&add(selectedRecord)}>Add copy</button><button disabled={selectedExtra?extraCount===0:selectedIndex<0||count===0} onClick={()=>selectedExtra?changeExtra(selected,-1):selectedRecord&&mainDeckEligible(selectedRecord)?change(selectedRecord,-1):removeUnknown(selectedIndex)}>Remove copy</button><button disabled={selectedExtra||selectedIndex<0} onClick={()=>onAssign(selectedIndex)}>Assignments</button></div><p className="muted">{selectedExtra?extraCount:count} in {selectedExtra?'Extra Deck':'Main Deck'} {selectedRecord?`· ID ${selectedRecord.id}`:''}</p>{selectedRecord?<><p>{[selectedRecord.type,selectedRecord.attribute,selectedRecord.race,selectedRecord.archetype].filter(Boolean).join(' · ')}</p>{selectedExtra&&<p className="muted">Extra Deck cards are saved with your build but excluded from opening-hand statistics.</p>}<p className="vb-effect">{selectedRecord.description}</p></>:<p>No exact catalog match.</p>}</>:<p className="muted">Select a deck or library card to see its details.</p>}<p className="muted">YGOPRODeck · {art.length} local images cached. Copy limits here are structural; current Master Duel banlist is not enforced.</p></aside>
    </div>
  </div>
}
