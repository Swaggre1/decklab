import { useEffect, useState } from 'react'
import type { DragEvent } from 'react'
import { addToZone, deckArtworkIds } from './interactions'
import type { DeckZone } from './interactions'
import { probabilityAtLeast } from '../math/probability'
import type { Deck } from '../model/deck'
import type { analyzeDeck } from '../math/analysis'
import { BuilderSummary } from './BuilderSummary'
import { emptyHistory, recordEdit, undoEdit, redoEdit } from './editHistory'
import { deckSize, extraDeckSize } from '../model/deck'
import { parseLibrary, searchLibrary } from './catalog'
import type { LibraryCard, LibrarySnapshot } from './catalog'
import { changeLibraryQuantity, changeExtraQuantity, extraDeckEligible, extraQuantityFor, indexLibrary, lookupLibrary, mainDeckEligible, quantityFor } from './deckBridge'
import { CardFace } from './CardFace'
import { HandLab, BuildCompare, QuickRatios } from './BuilderTools'
import { PackageTools } from './PackageTools'
import { StrategyTools } from '../strategy/StrategyTools'
import { addCandidate } from './packageOperations'
import './visual.css'

export function VisualBuilder({deck,baseline,builds,hand,onChange:applyDeck,onAssign,onImport,onAnalyze,onOptimize,packages,onPackages,onImportYdk,analysis,incomplete,onAssignments}:{deck:Deck;baseline:Deck|null;builds:{id:number;deck:Deck}[];hand:5|6;onChange:(deck:Deck)=>void;onAssign:(index:number)=>void;onImport:()=>void;onAnalyze:()=>void;onOptimize:()=>void;packages:Deck[];onPackages:(p:Deck[])=>void;onImportYdk:(d:Deck)=>void;analysis:ReturnType<typeof analyzeDeck>|null;incomplete:number;onAssignments:()=>void}) {
  const [tool,setTool]=useState<'builder'|'hands'|'compare'|'packages'|'strategy'>('builder')
  const [snapshot,setSnapshot]=useState<LibrarySnapshot|null>(null)
  const [error,setError]=useState('')
  const [art,setArt]=useState<number[]>([])
  const [query,setQuery]=useState('')
  const [type,setType]=useState('')
  const [attribute,setAttribute]=useState('')
  const [effects,setEffects]=useState(false)
  const [page,setPage]=useState(0)
  const [selected,setSelected]=useState('')
  const [dragging,setDragging]=useState<number|null>(null)
  const [artNotice,setArtNotice]=useState('')
  const [artBusy,setArtBusy]=useState(false)
  const localArtwork=import.meta.env.DEV
  const [history,setHistory]=useState(emptyHistory)
  const [grouped,setGrouped]=useState(false)
  const [zone,setZone]=useState<'all'|'main'|'extra'>('all')
  const [level,setLevel]=useState('')
  const [cachedOnly,setCachedOnly]=useState(false)
  function onChange(next:Deck){setHistory(recordEdit(history,deck,next));applyDeck(next)}
  function undo(){const result=undoEdit(history,deck);if(result){setHistory(result.history);applyDeck(result.deck);setError('')}}
  function redo(){const result=redoEdit(history,deck);if(result){setHistory(result.history);applyDeck(result.deck);setError('')}}
  function resetFilters(){setQuery('');setType('');setAttribute('');setEffects(false);setZone('all');setLevel('');setCachedOnly(false);setPage(0)}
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
  const matches=searchLibrary(cards,{query,type,attribute,effectText:effects,level:level===''?undefined:Number(level)}).filter(c=>(zone==='all'||(zone==='main'?mainDeckEligible(c):extraDeckEligible(c)))&&(!cachedOnly||artSet.has(c.id)))
  const pageSize=24,pages=Math.max(1,Math.ceil(matches.length/pageSize)),visiblePage=Math.min(page,pages-1)
  const active=deck.cards.map((c,i)=>({c,i,record:lookupLibrary(index,c.name)})).filter(x=>x.c.quantity>0)
  const selectedRecord=lookupLibrary(index,selected)
  const selectedIndex=deck.cards.findIndex(c=>c.name.trim().toLowerCase()===selected.trim().toLowerCase())
  const count=selectedRecord?quantityFor(deck,selectedRecord):deck.cards[selectedIndex]?.quantity??0
  const size=deckSize(deck)
  const extraSize=extraDeckSize(deck)
  const selectedExtra=selectedRecord ? extraDeckEligible(selectedRecord) : extraQuantityFor(deck,selected)>0
  const extraCount=extraQuantityFor(deck,selected)
  const artwork = deckArtworkIds(deck,index,artSet)
  async function downloadArtwork(ids:number[]){
    if(artBusy||!ids.length)return
    setArtBusy(true);setArtNotice(`Downloading artwork for ${ids.length} card names…`)
    try{
      const response=await fetch(`${import.meta.env.BASE_URL}__decklab/artwork`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids})})
      const result=await response.json() as {cached?:number[];downloaded?:number;reused?:number;failed?:{id:number;reason:string}[];error?:string}
      if(!response.ok||!Array.isArray(result.cached))throw new Error(result.error??'Start DeckLab with the updated npm run dev command.')
      setArt(result.cached)
      setArtNotice(`${result.downloaded??0} downloaded · ${result.reused??0} reused${result.failed?.length?` · ${result.failed.length} failed: ${result.failed[0].reason}`:''}`)
    }catch(e){setArtNotice(`Artwork unavailable: ${String(e)}. Check the local server and retry.`)}finally{setArtBusy(false)}
  }
  function drop(e:DragEvent<HTMLDivElement>,zone:DeckZone){
    e.preventDefault();setDragging(null)
    const id=Number(e.dataTransfer.getData('application/x-decklab-card'))
    const card=cards.find(c=>c.id===id)
    if(!card||lookupLibrary(index,card.name)?.id!==card.id)return
    try{onChange(addToZone(deck,card,zone));setSelected(card.name);setError('')}catch(err){setError(String(err))}
  }
  const dragged=dragging===null?null:cards.find(c=>c.id===dragging)
  function dragOver(e:DragEvent<HTMLDivElement>){if(e.dataTransfer.types.includes('application/x-decklab-card')){e.preventDefault();e.dataTransfer.dropEffect='copy'}}
  function changeExtra(name:string,delta:1|-1){
    try{onChange(changeExtraQuantity(deck,name,delta));setError('');setSelected(name)}catch(e){setError(String(e))}
  }
  function add(card:LibraryCard){if(extraDeckEligible(card))changeExtra(card.name,1);else change(card,1)}
  function canAdd(card:LibraryCard){return lookupLibrary(index,card.name)?.id===card.id && (extraDeckEligible(card) ? extraSize<15&&extraQuantityFor(deck,card.name)<3&&quantityFor(deck,card)===0 : mainDeckEligible(card)&&size<60&&quantityFor(deck,card)<3&&extraQuantityFor(deck,card.name)===0)}
  function change(card:LibraryCard,delta:1|-1){
    try{onChange(changeLibraryQuantity(deck,card,delta));setError('');setSelected(card.name)}catch(e){setError(String(e))}
  }
  function removeUnknown(i:number){onChange({...deck,cards:deck.cards.map((c,j)=>j===i?{...c,quantity:Math.max(0,c.quantity-1)}:c)});setError('');setSelected(deck.cards[i]?.name??'')}
  function rightAdd(card:LibraryCard){setSelected(card.name);if(canAdd(card))add(card);else setError('Cannot add another copy: check the deck capacity, copy limit or card type.')}
  return <div className="vb">
    <div className="segmented bt-toolbar" aria-label="Deck builder tools">{([ ['builder','Build deck'],['hands','Test hands'],['compare','Compare builds'],['packages','Packages & candidates'],['strategy','Strategy']] as const).map(([id,label])=><button key={id} className={tool===id?'active':''} aria-pressed={tool===id} onClick={()=>setTool(id)}>{label}</button>)}</div>
    {tool==='strategy'?<StrategyTools deck={deck} hand={hand} onChange={onChange}/>:tool==='hands'?<HandLab key={JSON.stringify(deck)} deck={deck} index={index} art={artSet}/>:tool==='compare'?<BuildCompare deck={deck} baseline={baseline} builds={builds} index={index} art={artSet} hand={hand}/>:tool==='packages'?<PackageTools deck={deck} packages={packages} builds={builds} library={cards} onChange={onChange} onPackages={onPackages} onImportYdk={onImportYdk}/>:<>
    <div className="vb-toolbar panel"><div><p className="muted">Left-click to inspect · Right-click library to add · Right-click deck to remove</p></div><div className="actions wrap"><button onClick={onImport} className="primary">Import deck</button><button onClick={onOptimize}>Optimize</button></div></div>
    {error&&<p className="notice error" role="alert">{error}</p>}
    <div className="vb-editbar"><div className="actions wrap"><button disabled={!history.past.length} onClick={undo}>↶ Undo</button><button disabled={!history.future.length} onClick={redo}>↷ Redo</button></div><div className="segmented" aria-label="Deck view"><button aria-pressed={!grouped} className={!grouped?'active':''} onClick={()=>setGrouped(false)}>All copies</button><button aria-pressed={grouped} className={grouped?'active':''} onClick={()=>setGrouped(true)}>Group copies</button></div></div>
    <div className="vb-layout">
      <section className="panel vb-deck"><div className="vb-heading"><h2>Main Deck <small>{size} / 40–60</small></h2><span className="muted">{active.length} names</span></div>      <div className="vb-artwork-bar"><button disabled={!localArtwork||artBusy||!artwork.ids.length} onClick={()=>void downloadArtwork(artwork.ids)}>{artBusy?'Downloading…':artwork.ids.length?`Download deck artwork (${artwork.ids.length})`:'Deck artwork cached'}</button>{artNotice&&<span role="status">{artNotice}</span>}{!localArtwork&&<span>Artwork downloads are available in the local development app.</span>}{artwork.unmatched.length>0&&snapshot&&<span>Unmatched: {artwork.unmatched.join(', ')}</span>}</div>

      <div className={`vb-deck-grid vb-drop-zone ${dragged&&mainDeckEligible(dragged)?'vb-drop-ready':''}`} onDragOver={dragOver} onDrop={e=>drop(e,'main')}>{active.flatMap(({c,i,record})=>Array.from({length:grouped?1:c.quantity},(_,copy)=><div key={`${i}:${copy}`} className={`vb-tile ${selected===c.name?'vb-selected':''}`}><button className="vb-face-button" aria-label={`Inspect ${c.name}`} aria-pressed={selected===c.name} onClick={()=>setSelected(c.name)} onContextMenu={e=>{e.preventDefault();if(record&&mainDeckEligible(record))change(record,-1);else removeUnknown(i)}} title="Left-click to inspect · Right-click to remove">{grouped&&<span className="vb-copy-badge">×{c.quantity}</span>}<CardFace key={record?.id??c.name} card={record} name={c.name} art={artSet}/></button><div className="vb-controls"><button aria-label={`Remove a copy of ${c.name}`} onClick={()=>record&&mainDeckEligible(record)?change(record,-1):removeUnknown(i)}>−</button><button aria-label={`Add copy of ${c.name}`} disabled={!record||!canAdd(record)} onClick={()=>record&&add(record)}>+</button><button aria-label={`Edit assignments for ${c.name}`} onClick={()=>onAssign(i)}>Edit</button></div></div>))}</div>
      {!active.length&&<p className="empty">Your deck is empty. Search the library and add a card, or import an existing deck.</p>}
      {active.some(x=>!x.record)&&snapshot&&<p className="muted">Unmatched card names are retained, not guessed. Edit their names in assignments if needed.</p>}
      <div className="vb-heading vb-extra-heading"><h2>Extra Deck <small>{extraSize} / 15</small></h2><span className="muted">Not drawn in opening hands</span></div>
      <div className={`vb-deck-grid vb-drop-zone ${dragged&&extraDeckEligible(dragged)?'vb-drop-ready':''}`} onDragOver={dragOver} onDrop={e=>drop(e,'extra')}>{(deck.extraDeck??[]).filter(c=>c.quantity>0).flatMap(c=>Array.from({length:grouped?1:c.quantity},(_,copy)=><div key={`${c.name}:${copy}`} className={`vb-tile ${selected===c.name?'vb-selected':''}`}><button className="vb-face-button" aria-label={`Inspect ${c.name}`} aria-pressed={selected===c.name} onClick={()=>setSelected(c.name)} onContextMenu={e=>{e.preventDefault();changeExtra(c.name,-1)}} title="Left-click to inspect · Right-click to remove">{grouped&&<span className="vb-copy-badge">×{c.quantity}</span>}<CardFace key={c.name} card={lookupLibrary(index,c.name)} name={c.name} art={artSet}/></button><div className="vb-controls"><button aria-label={`Remove Extra Deck copy of ${c.name}`} onClick={()=>changeExtra(c.name,-1)}>−</button><button aria-label={`Add Extra Deck copy of ${c.name}`} disabled={extraSize>=15||c.quantity>=3||deck.cards.some(row=>row.quantity>0&&row.name.trim().toLowerCase()===c.name.trim().toLowerCase())} onClick={()=>changeExtra(c.name,1)}>+</button></div></div>))}</div>
      {!extraSize&&<p className="empty">Add Fusion, Synchro, Xyz or Link monsters from the library.</p>}
      <details className="vb-candidates"><summary>Zero-copy candidates ({deck.cards.filter(c=>c.quantity===0).length})</summary><p className="muted">Removed names retain their assignments for reuse and optimization.</p>{deck.cards.map((c,i)=>({c,i})).filter(x=>x.c.quantity===0).map(({c,i})=><div className="vb-candidate" key={i}><span>{c.name}</span><button onClick={()=>onAssign(i)}>Edit</button></div>)}</details>
      <BuilderSummary analysis={analysis} hand={hand} incomplete={incomplete} onAnalyze={onAnalyze} onAssignments={onAssignments}/>
      </section>
      <section className="panel vb-library"><div className="vb-heading"><h2>Card library</h2><span className="muted">{snapshot?`${cards.length.toLocaleString()} records`:'Loading…'}</span></div>
        <label>Search<input placeholder="Name, archetype, passcode…" value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}}/></label>
        <details className="vb-filter-disclosure"><summary>Filters {type||attribute||level||zone!=='all'||effects||cachedOnly?'· active':''}</summary><div className="vb-filters"><label>Deck<select value={zone} onChange={e=>{const value=e.target.value;setZone(value==='main'||value==='extra'?value:'all');setPage(0)}}><option value="all">All cards</option><option value="main">Main Deck</option><option value="extra">Extra Deck</option></select></label><label>Level / Rank<select value={level} onChange={e=>{setLevel(e.target.value);setPage(0)}}><option value="">Any</option>{Array.from({length:13},(_,i)=><option key={i} value={i}>{i}</option>)}</select></label><label>Type<select value={type} onChange={e=>{setType(e.target.value);setPage(0)}}><option value="">All</option>{types.map(t=><option key={t}>{t}</option>)}</select></label><label>Attribute<select value={attribute} onChange={e=>{setAttribute(e.target.value);setPage(0)}}><option value="">All</option>{attributes.map(a=><option key={a}>{a}</option>)}</select></label></div>
        <div className="vb-filter-options"><label className="vb-check"><input type="checkbox" checked={cachedOnly} onChange={e=>{setCachedOnly(e.target.checked);setPage(0)}}/> Cached artwork only</label><button onClick={resetFilters}>Clear filters</button></div><label className="vb-check"><input type="checkbox" checked={effects} onChange={e=>{setEffects(e.target.checked);setPage(0)}}/> Include effect text</label></details>
        <div className="vb-heading"><span>{matches.length.toLocaleString()} results</span><small>Page {visiblePage+1} / {pages}</small></div>
        <div className="vb-artwork-bar"><button disabled={!localArtwork||artBusy||!matches.slice(visiblePage*pageSize,(visiblePage+1)*pageSize).some(c=>!artSet.has(c.id))} onClick={()=>void downloadArtwork(matches.slice(visiblePage*pageSize,(visiblePage+1)*pageSize).filter(c=>!artSet.has(c.id)).map(c=>c.id))}>Download visible artwork</button></div><div className="vb-library-grid">{matches.slice(visiblePage*pageSize,(visiblePage+1)*pageSize).map(c=>{const q=extraDeckEligible(c)?extraQuantityFor(deck,c.name):quantityFor(deck,c);return <div key={c.id} className={`vb-tile ${selected===c.name?'vb-selected':''}`}><button className="vb-face-button" aria-label={`Inspect ${c.name}`} aria-pressed={selected===c.name} onClick={()=>setSelected(c.name)} onContextMenu={e=>{e.preventDefault();rightAdd(c)}} title="Left-click to inspect · Right-click to add" onDoubleClick={()=>{if(canAdd(c))add(c)}} draggable={canAdd(c)} onDragStart={e=>{e.dataTransfer.setData('application/x-decklab-card',String(c.id));e.dataTransfer.effectAllowed='copy';setDragging(c.id)}} onDragEnd={()=>setDragging(null)}><CardFace key={c.id} card={c} name={c.name} art={artSet}/></button><div className="vb-controls"><button aria-label={`Add ${c.name}`} disabled={!canAdd(c)} onClick={()=>add(c)}>+</button><span>{q}/3</span></div></div>})}</div>
        <div className="actions vb-pages"><button disabled={!visiblePage} onClick={()=>setPage(visiblePage-1)}>Previous</button><button disabled={visiblePage+1>=pages} onClick={()=>setPage(visiblePage+1)}>Next</button></div>{snapshot&&!matches.length&&<p className="empty">No matches. Try clearing the filters.</p>}
      </section>
      <aside className="panel vb-inspector"><div className="vb-heading"><h2>Card details</h2></div>{selected?<><CardFace key={selected} card={selectedRecord} name={selected} art={artSet}/><h3>{selected}</h3>{selectedRecord&&!artSet.has(selectedRecord.id)&&<button disabled={!localArtwork||artBusy} onClick={()=>void downloadArtwork([selectedRecord.id])}>Download card artwork</button>}<div className="actions wrap"><button disabled={!selectedRecord||!canAdd(selectedRecord)} onClick={()=>selectedRecord&&add(selectedRecord)}>Add copy</button><button disabled={selectedExtra?extraCount===0:selectedIndex<0||count===0} onClick={()=>selectedExtra?changeExtra(selected,-1):selectedRecord&&mainDeckEligible(selectedRecord)?change(selectedRecord,-1):removeUnknown(selectedIndex)}>Remove copy</button><button disabled={selectedExtra||selectedIndex<0} onClick={()=>onAssign(selectedIndex)}>Assignments</button>{selectedRecord&&mainDeckEligible(selectedRecord)&&selectedIndex<0&&<button onClick={()=>{try{onChange(addCandidate(deck,selectedRecord));setError('')}catch(e){setError(String(e))}}}>Add as candidate (0 copies)</button>}</div>{!selectedExtra&&selectedIndex>=0&&size>=5&&size<=60&&count>=0&&count<=size&&<div className="vb-draw-preview"><strong>Chance to open this card</strong><div><span>5 cards</span><b>{(probabilityAtLeast(size,count,5,1)*100).toFixed(2)}%</b></div>{size>=6&&<div><span>6 cards</span><b>{(probabilityAtLeast(size,count,6,1)*100).toFixed(2)}%</b></div>}<small>At least one copy, regardless of strategic assignments.</small></div>}{!selectedExtra&&selectedIndex>=0&&<QuickRatios key={selected} deck={deck} name={deck.cards[selectedIndex].name} hand={hand} onChange={onChange}/>}<p className="muted">{selectedExtra?extraCount:count} in {selectedExtra?'Extra Deck':'Main Deck'} {selectedRecord?`· ID ${selectedRecord.id}`:''}</p>{selectedRecord?<><p>{[selectedRecord.type,selectedRecord.attribute,selectedRecord.race,selectedRecord.archetype].filter(Boolean).join(' · ')}</p>{selectedExtra&&<p className="muted">Extra Deck cards are saved with your build but excluded from opening-hand statistics.</p>}<p className="vb-effect">{selectedRecord.description}</p></>:<p>No exact catalog match.</p>}</>:<div className="vb-inspector-empty"><span className="vb-empty-symbol" aria-hidden="true">◇</span><h3>Select a card</h3><p className="muted">Card effects, copy counts and draw probabilities appear here.</p></div>}<details className="vb-source"><summary>Card data & legality</summary><p className="muted">YGOPRODeck · {art.length} local images cached. Current Master Duel banlist is not enforced.</p></details></aside>
    </div>
    </>}
  </div>
}
