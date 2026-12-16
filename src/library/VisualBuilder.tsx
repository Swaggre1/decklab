import { useEffect, useMemo, useState } from 'react'
import type { DragEvent } from 'react'
import { addToZone, deckArtworkIds } from './interactions'
import type { DeckZone } from './interactions'
import { probabilityAtLeast } from '../math/probability'
import type { Deck } from '../model/deck'
import type { analyzeDeck } from '../math/analysis'
import { BuilderSummary } from './BuilderSummary'
import type { EditHistory } from './editHistory'
import { deckSize, extraDeckSize } from '../model/deck'
import { searchLibrary } from './catalog'
import type { LibraryCard } from './catalog'
import { changeLibraryQuantity, changeExtraQuantity, extraDeckEligible, extraQuantityFor, indexLibrary, lookupLibrary, mainDeckEligible, quantityFor } from './deckBridge'
import { BulkActions, RoleMarks, HandWorkbench } from '../analysis/HandWorkbench'
import { CardFace } from './CardFace'
import { HandLab, BuildCompare, QuickRatios } from './BuilderTools'
import { PackageTools } from './PackageTools'
import { StrategyTools } from '../strategy/StrategyTools'
import { addCandidate } from './packageOperations'
import { selectNames } from './selection'
import { auditZones, repairZones } from './repairDeck'
import './visual.css'

export function VisualBuilder({deck,baseline,builds,hand,onChange:applyDeck,onAssign,onAnalyze,onOptimize,packages,onPackages,onImportYdk,analysis,incomplete,onAssignments,onResearchCard,catalog,artSet,catalogStatus,artEnabled,artBusy,artNotice,downloadArtwork,onArtToggle,history,onUndo,onRedo,scope}:{scope:string;deck:Deck;history:EditHistory;onUndo:()=>void;onRedo:()=>void;baseline:Deck|null;builds:{id:number;deck:Deck}[];hand:5|6;onChange:(deck:Deck)=>void;onAssign:(index:number)=>void;onAnalyze:()=>void;onOptimize:()=>void;packages:Deck[];onPackages:(p:Deck[])=>void;onImportYdk:(d:Deck)=>void;analysis:ReturnType<typeof analyzeDeck>|null;incomplete:number;onAssignments:()=>void;onResearchCard?:(name:string)=>void;catalog:readonly LibraryCard[];artSet:ReadonlySet<number>;catalogStatus:string;artEnabled:boolean;artBusy:boolean;artNotice:string;downloadArtwork:(ids:readonly number[],automatic?:boolean)=>Promise<void>;onArtToggle:()=>void}) {
  const [tool,setTool]=useState<'builder'|'hands'|'compare'|'packages'|'strategy'>('builder')
  const [error,setError]=useState('')
  const [query,setQuery]=useState('')
  const [type,setType]=useState('')
  const [attribute,setAttribute]=useState('')
  const [effects,setEffects]=useState(false)
  const [page,setPage]=useState(0)
  const [selected,setSelected]=useState('')
  const [bulk,setBulk]=useState<string[]>([])
  const [selectMode,setSelectMode]=useState(false)
  const [anchor,setAnchor]=useState<string|null>(null)
  const [dragging,setDragging]=useState<number|null>(null)
  const localArtwork=import.meta.env.DEV
  const [grouped,setGrouped]=useState(false)
  const [ratioCard,setRatioCard]=useState<string|null>(null)
  const [liveOpen,setLiveOpen]=useState(false)
  const [zone,setZone]=useState<'all'|'main'|'extra'>('all')
  const [level,setLevel]=useState('')
  const [cachedOnly,setCachedOnly]=useState(false)
  function onChange(next:Deck){setBulk(old=>old.filter(n=>next.cards.some(c=>c.name===n&&c.quantity>0)));applyDeck(next)}
  function undo(){onUndo();setError('')}
  function redo(){onRedo();setError('')}
  function resetFilters(){setQuery('');setType('');setAttribute('');setEffects(false);setZone('all');setLevel('');setCachedOnly(false);setPage(0)}
  const cards=catalog
  const index=useMemo(()=>indexLibrary(cards),[cards])
  const types=useMemo(()=>[...new Set(cards.map(c=>c.type))].sort(),[cards])
  const attributes=useMemo(()=>[...new Set(cards.map(c=>c.attribute).filter(Boolean))].sort(),[cards])
  const matches=useMemo(()=>searchLibrary(cards,{query,type,attribute,effectText:effects,level:level===''?undefined:Number(level)}).filter(c=>(mainDeckEligible(c)||extraDeckEligible(c))&&(zone==='all'||(zone==='main'?mainDeckEligible(c):extraDeckEligible(c)))&&(!cachedOnly||artSet.has(c.id))),[cards,query,type,attribute,effects,level,zone,cachedOnly,artSet])
  const pageSize=24,pages=Math.max(1,Math.ceil(matches.length/pageSize)),visiblePage=Math.min(page,pages-1)
  const active=deck.cards.map((c,i)=>({c,i,record:lookupLibrary(index,c.name)})).filter(x=>x.c.quantity>0)
  const activeNames=active.map(x=>x.c.name)
  const selectedNames=bulk.filter(n=>activeNames.includes(n))
  const zoneAudit=useMemo(()=>auditZones(deck,index),[deck,index])
  function selectMain(name:string,range:boolean,multi:boolean){setSelected(name);setRatioCard(null);setBulk(old=>selectNames(old,activeNames,name,anchor,range,multi||selectMode));if(!range)setAnchor(name)}
  function inspectOther(name:string){setSelected(name);setRatioCard(null);if(!selectMode){setBulk([]);setAnchor(null)}}
  const selectedRecord=lookupLibrary(index,selected)
  const selectedIndex=deck.cards.findIndex(c=>c.name.trim().toLowerCase()===selected.trim().toLowerCase())
  const count=selectedRecord?quantityFor(deck,selectedRecord):deck.cards[selectedIndex]?.quantity??0
  const size=deckSize(deck)
  const extraSize=extraDeckSize(deck)
  const selectedExtra=count>0?false:extraQuantityFor(deck,selected)>0||!!(selectedRecord&&extraDeckEligible(selectedRecord))
  const extraCount=extraQuantityFor(deck,selected)
  const artwork = deckArtworkIds(deck,index,artSet)
  const artworkKey=[...new Set([...artwork.ids,...matches.slice(visiblePage*pageSize,(visiblePage+1)*pageSize).filter(c=>!artSet.has(c.id)).map(c=>c.id)])].join(',')
  useEffect(()=>{if(!localArtwork||!artEnabled||artBusy||!artworkKey||tool!=='builder')return;let cancelled=false;void Promise.resolve().then(()=>{if(!cancelled)void downloadArtwork(artworkKey.split(',').map(Number),true)});return()=>{cancelled=true}},[localArtwork,artEnabled,artBusy,artworkKey,tool,downloadArtwork])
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
    <div className="builder-toolnav"><nav aria-label="Deck tools">{([['builder','Cards'],['hands','Test hands'],['compare','Compare builds']] as const).map(([id,label])=><button key={id} className={tool===id?'active':''} aria-pressed={tool===id} onClick={()=>setTool(id)}>{label}</button>)}<button onClick={onAssignments}>Assignments{incomplete>0?` (${incomplete})`:''}</button></nav><details className="builder-more"><summary>{tool==='packages'?'Packages & candidates':tool==='strategy'?'Strategy':'Advanced tools'} ▾</summary><div><button className={tool==='packages'?'active':''} onClick={e=>{setTool('packages');e.currentTarget.closest('details')?.removeAttribute('open')}}>Packages & candidates</button><button className={tool==='strategy'?'active':''} onClick={e=>{setTool('strategy');e.currentTarget.closest('details')?.removeAttribute('open')}}>Strategy</button></div></details></div>
    {tool==='strategy'?<StrategyTools deck={deck} hand={hand} onChange={onChange}/>:tool==='hands'?<><HandWorkbench initialView="test" deck={deck} baseline={baseline} hand={hand} cards={cards} art={artSet} scope={scope} onChange={onChange}/><details><summary>Advanced hand log</summary><HandLab key={JSON.stringify(deck)} deck={deck} index={index} art={artSet}/></details></>:tool==='compare'?<BuildCompare deck={deck} baseline={baseline} builds={builds} index={index} art={artSet} hand={hand}/>:tool==='packages'?<PackageTools deck={deck} packages={packages} builds={builds} library={[...cards]} onChange={onChange} onPackages={onPackages} onImportYdk={onImportYdk}/>:<>
    <div className="vb-toolbar panel"><p className="muted">Click to inspect · Right-click to add/remove · Ctrl or Shift to select multiple</p><button className="text-link" onClick={onOptimize}>Advanced optimizer</button></div>
    {catalogStatus&&<p className="muted" role="status">{catalogStatus}</p>}{error&&<p className="notice error" role="alert">{error}</p>}
    {zoneAudit.count>0&&<div className="notice warn"><div>{zoneAudit.count} copies are in the wrong deck zone. <small>Repair this build without modifying its original or comparison baseline.</small></div><button onClick={()=>{try{onChange(repairZones(deck,index));setError('')}catch(e){setError(String(e))}}}>Repair deck zones</button></div>}
    <div className="vb-editbar"><div className="actions wrap"><button className="primary" onClick={onAnalyze}>Analyze deck →</button><button disabled={!history.past.length} onClick={undo}>↶ Undo</button><button disabled={!history.future.length} onClick={redo}>↷ Redo</button></div><div className="segmented" aria-label="Deck view"><button aria-pressed={!grouped} className={!grouped?'active':''} onClick={()=>setGrouped(false)}>All copies</button><button aria-pressed={grouped} className={grouped?'active':''} onClick={()=>setGrouped(true)}>Group copies</button></div></div>
    <details className="builder-live-strip" open={liveOpen} onToggle={e=>setLiveOpen(e.currentTarget.open)}><summary>Live deck analysis</summary>{liveOpen&&<BuilderSummary baseline={baseline} deck={deck} analysis={analysis} hand={hand} incomplete={incomplete} onAnalyze={onAnalyze} onAssignments={onAssignments}/>}</details>
    <div className="vb-layout">
      <section className="panel vb-deck"><div className="vb-heading"><h2>Main Deck <small>{size} / 40–60</small></h2><span className="muted">{active.length} names</span></div>      <div className="vb-artwork-bar">{localArtwork&&<button onClick={onArtToggle}>{artEnabled?'Auto artwork on':'Enable auto artwork'}</button>}<button disabled={!localArtwork||artBusy||!artwork.ids.length} onClick={()=>void downloadArtwork(artwork.ids)}>{artBusy?'Downloading…':artwork.ids.length?`Download deck artwork (${artwork.ids.length})`:'Deck artwork cached'}</button>{artNotice&&<span role="status">{artNotice}</span>}{!localArtwork&&<span>Artwork downloads are available in the local development app.</span>}{artwork.unmatched.length>0&&cards.length>0&&<span>Unmatched: {artwork.unmatched.join(', ')}</span>}</div>

      <div className="dl26-row"><button aria-pressed={selectMode} onClick={()=>{setSelectMode(!selectMode);if(selectMode){setBulk([]);setAnchor(null)}}}>{selectMode?'Finish selecting':'Select multiple'}</button><button disabled={!active.length} onClick={()=>{setBulk(active.map(x=>x.c.name));setAnchor(null);setSelectMode(true)}}>Select all</button>{selectedRecord?.archetype&&<button onClick={()=>setBulk(active.filter(x=>x.record?.archetype===selectedRecord.archetype).map(x=>x.c.name))}>Select {selectedRecord.archetype}</button>}</div><small className="deck-edit-hint">Click to inspect · Ctrl/Shift-click to select · Right-click to remove</small><BulkActions deck={deck} scope={scope} names={selectedNames} onClear={()=>{setBulk([]);setAnchor(null)}} onChange={onChange} cards={cards} art={artSet} onComboMode={()=>setSelectMode(true)}/><div className={`vb-deck-grid vb-drop-zone ${dragged&&mainDeckEligible(dragged)?'vb-drop-ready':''}`} onDragOver={dragOver} onDrop={e=>drop(e,'main')}>{active.flatMap(({c,i,record})=>Array.from({length:grouped?1:c.quantity},(_,copy)=><div key={`${i}:${copy}`} className={`vb-tile ${selectedNames.includes(c.name)?'dl26-bulk-selected':selected===c.name?'vb-selected':''}`}><button className="vb-face-button" aria-label={`Inspect ${c.name}`} aria-pressed={selectedNames.includes(c.name)} onClick={e=>selectMain(c.name,e.shiftKey,e.ctrlKey||e.metaKey)} onContextMenu={e=>{e.preventDefault();if(record&&mainDeckEligible(record))change(record,-1);else removeUnknown(i)}} title={`${c.name} · Right-click to remove`}>{grouped&&<span className="vb-copy-badge">×{c.quantity}</span>}<CardFace key={record?.id??c.name} card={record} name={c.name} art={artSet}/><RoleMarks card={c}/></button><div className="vb-controls"><button aria-label={`Remove a copy of ${c.name}`} onClick={()=>record&&mainDeckEligible(record)?change(record,-1):removeUnknown(i)}>−</button><button aria-label={`Add copy of ${c.name}`} disabled={!record||!canAdd(record)} onClick={()=>record&&add(record)}>+</button><button aria-label={`Edit assignments for ${c.name}`} onClick={()=>onAssign(i)}>Edit</button></div></div>))}</div>
      {!active.length&&<p className="empty">Your deck is empty. Search the library and add a card, or import an existing deck.</p>}
      {active.some(x=>!x.record)&&cards.length>0&&<p className="muted">Unmatched card names are retained, not guessed. Edit their names in assignments if needed.</p>}
      <div className="vb-heading vb-extra-heading"><h2>Extra Deck <small>{extraSize} / 15</small></h2><span className="muted">Not drawn in opening hands</span></div>
      <div className={`vb-deck-grid vb-drop-zone ${dragged&&extraDeckEligible(dragged)?'vb-drop-ready':''}`} onDragOver={dragOver} onDrop={e=>drop(e,'extra')}>{(deck.extraDeck??[]).filter(c=>c.quantity>0).flatMap(c=>Array.from({length:grouped?1:c.quantity},(_,copy)=><div key={`${c.name}:${copy}`} className={`vb-tile ${selected===c.name?'vb-selected':''}`}><button className="vb-face-button" aria-label={`Inspect ${c.name}`} aria-pressed={selected===c.name} onClick={()=>inspectOther(c.name)} onContextMenu={e=>{e.preventDefault();changeExtra(c.name,-1)}} title="Left-click to inspect · Right-click to remove">{grouped&&<span className="vb-copy-badge">×{c.quantity}</span>}<CardFace key={c.name} card={lookupLibrary(index,c.name)} name={c.name} art={artSet}/></button><div className="vb-controls"><button aria-label={`Remove Extra Deck copy of ${c.name}`} onClick={()=>changeExtra(c.name,-1)}>−</button><button aria-label={`Add Extra Deck copy of ${c.name}`} disabled={extraSize>=15||c.quantity>=3||deck.cards.some(row=>row.quantity>0&&row.name.trim().toLowerCase()===c.name.trim().toLowerCase())} onClick={()=>changeExtra(c.name,1)}>+</button></div></div>))}</div>
      {!extraSize&&<p className="empty">Add Fusion, Synchro, Xyz or Link monsters from the library.</p>}
      <details className="vb-candidates"><summary>Zero-copy candidates ({deck.cards.filter(c=>c.quantity===0).length})</summary><p className="muted">Removed names retain their assignments for reuse and optimization.</p>{deck.cards.map((c,i)=>({c,i})).filter(x=>x.c.quantity===0).map(({c,i})=><div className="vb-candidate" key={i}><span>{c.name}</span><button disabled={size>=60} onClick={()=>{onChange({...deck,cards:deck.cards.map((row,j)=>j===i?{...row,quantity:1}:row)});setSelected(c.name)}}>Restore copy</button><button onClick={()=>onAssign(i)}>Edit roles</button></div>)}</details>

      </section>
      <section className="panel vb-library"><div className="vb-heading"><h2>Card library</h2><span className="muted">{cards.length?`${cards.length.toLocaleString()} records`:'Unavailable'}</span></div>
        <label>Search<div className="library-search-row"><input placeholder="Name, archetype, passcode…" value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}}/>{query&&<button aria-label="Clear card search" onClick={()=>{setQuery('');setPage(0)}}>×</button>}</div></label><small className="deck-edit-hint">Right-click or double-click to add · Drag to deck</small>
        <details className="vb-filter-disclosure"><summary>Filters {type||attribute||level||zone!=='all'||effects||cachedOnly?'· active':''}</summary><div className="vb-filters"><label>Deck<select value={zone} onChange={e=>{const value=e.target.value;setZone(value==='main'||value==='extra'?value:'all');setPage(0)}}><option value="all">All cards</option><option value="main">Main Deck</option><option value="extra">Extra Deck</option></select></label><label>Level / Rank<select value={level} onChange={e=>{setLevel(e.target.value);setPage(0)}}><option value="">Any</option>{Array.from({length:13},(_,i)=><option key={i} value={i}>{i}</option>)}</select></label><label>Type<select value={type} onChange={e=>{setType(e.target.value);setPage(0)}}><option value="">All</option>{types.map(t=><option key={t}>{t}</option>)}</select></label><label>Attribute<select value={attribute} onChange={e=>{setAttribute(e.target.value);setPage(0)}}><option value="">All</option>{attributes.map(a=><option key={a}>{a}</option>)}</select></label></div>
        <div className="vb-filter-options"><label className="vb-check"><input type="checkbox" checked={cachedOnly} onChange={e=>{setCachedOnly(e.target.checked);setPage(0)}}/> Cached artwork only</label><button onClick={resetFilters}>Clear filters</button></div><label className="vb-check"><input type="checkbox" checked={effects} onChange={e=>{setEffects(e.target.checked);setPage(0)}}/> Include effect text</label></details>
        <div className="vb-heading"><span>{matches.length.toLocaleString()} results</span><small>Page {visiblePage+1} / {pages}</small></div>
        {localArtwork&&<div className="vb-artwork-bar"><button disabled={artBusy||!matches.slice(visiblePage*pageSize,(visiblePage+1)*pageSize).some(c=>!artSet.has(c.id))} onClick={()=>void downloadArtwork(matches.slice(visiblePage*pageSize,(visiblePage+1)*pageSize).filter(c=>!artSet.has(c.id)).map(c=>c.id))}>Download visible artwork</button></div>}<div className="vb-library-grid">{matches.slice(visiblePage*pageSize,(visiblePage+1)*pageSize).map(c=>{const q=extraDeckEligible(c)?extraQuantityFor(deck,c.name):quantityFor(deck,c);return <div key={c.id} className={`vb-tile ${selected===c.name?'vb-selected':''}`}><button className="vb-face-button" aria-label={`Inspect ${c.name}`} aria-pressed={selected===c.name} onClick={()=>inspectOther(c.name)} onContextMenu={e=>{e.preventDefault();rightAdd(c)}} title={`${c.name} · Right-click to add`} onDoubleClick={()=>{if(canAdd(c))add(c)}} draggable={canAdd(c)} onDragStart={e=>{e.dataTransfer.setData('application/x-decklab-card',String(c.id));e.dataTransfer.effectAllowed='copy';setDragging(c.id)}} onDragEnd={()=>setDragging(null)}><CardFace key={c.id} card={c} name={c.name} art={artSet}/></button><div className="vb-controls"><button aria-label={`Add ${c.name}`} disabled={!canAdd(c)} onClick={()=>add(c)}>+</button><span>{q}/3</span></div></div>})}</div>
        <div className="actions vb-pages"><button disabled={!visiblePage} onClick={()=>setPage(visiblePage-1)}>Previous</button><button disabled={visiblePage+1>=pages} onClick={()=>setPage(visiblePage+1)}>Next</button></div>{cards.length>0&&!matches.length&&<div className="empty">No matching cards. <button onClick={resetFilters}>Clear search and filters</button></div>}
      </section>
      <aside key={selected||"empty"} className="panel vb-inspector" aria-label="Inspected card"><div className="vb-heading"><h2>Card details</h2></div>{selected?<><div className="vb-inspector-art" data-inspected-card={selected}><CardFace card={selectedRecord} name={selected} art={artSet}/></div><div className="vb-inspector-content" key={selected}><h3>{selected}</h3>{selectedRecord&&onResearchCard&&<button className="text-link" onClick={()=>onResearchCard(selected)}>Card research →</button>}{localArtwork&&selectedRecord&&!artSet.has(selectedRecord.id)&&<button disabled={artBusy} onClick={()=>void downloadArtwork([selectedRecord.id])}>Download card artwork</button>}<div className="actions wrap"><button disabled={!selectedRecord||!canAdd(selectedRecord)} onClick={()=>selectedRecord&&add(selectedRecord)}>Add copy</button><button disabled={selectedExtra?extraCount===0:selectedIndex<0||count===0} onClick={()=>selectedExtra?changeExtra(selected,-1):selectedRecord&&mainDeckEligible(selectedRecord)?change(selectedRecord,-1):removeUnknown(selectedIndex)}>Remove copy</button><button disabled={selectedExtra||selectedIndex<0} onClick={()=>onAssign(selectedIndex)}>Assignments</button>{!selectedExtra&&selectedIndex>=0&&<div className="role-buttons vb-role-quick">{([['Starter','independent-starter'],['Extender','extender'],['Hand trap','hand-trap']] as const).map(([label,role])=><button key={role} aria-pressed={deck.cards[selectedIndex].roles?.includes(role)??false} onClick={()=>onChange({...deck,cards:deck.cards.map((c,i)=>i===selectedIndex?{...c,roles:c.roles?.includes(role)?c.roles.filter(r=>r!==role):[...(c.roles??[]),role]}:c)})}>{label}</button>)}</div>}{selectedRecord&&mainDeckEligible(selectedRecord)&&selectedIndex<0&&<button onClick={()=>{try{onChange(addCandidate(deck,selectedRecord));setError('')}catch(e){setError(String(e))}}}>Add as candidate (0 copies)</button>}</div>{!selectedExtra&&selectedIndex>=0&&size>=5&&size<=60&&count>=0&&count<=size&&<div className="vb-draw-preview"><strong>Chance to open this card</strong><div><span>5 cards</span><b>{(probabilityAtLeast(size,count,5,1)*100).toFixed(2)}%</b></div>{size>=6&&<div><span>6 cards</span><b>{(probabilityAtLeast(size,count,6,1)*100).toFixed(2)}%</b></div>}<small>At least one copy, regardless of strategic assignments.</small></div>}{!selectedExtra&&selectedIndex>=0&&<>{ratioCard===selected?<QuickRatios key={selected} deck={deck} name={deck.cards[selectedIndex].name} hand={hand} onChange={onChange}/>:<button onClick={()=>setRatioCard(selected)}>Compare ratios</button>}</>}<p className="muted">{selectedExtra?extraCount:count} in {selectedExtra?'Extra Deck':'Main Deck'} {selectedRecord?`· ID ${selectedRecord.id}`:''}</p>{selectedRecord?<><p>{[selectedRecord.type,selectedRecord.attribute,selectedRecord.race,selectedRecord.archetype].filter(Boolean).join(' · ')}</p>{selectedExtra&&<p className="muted">Extra Deck cards are saved with your build but excluded from opening-hand statistics.</p>}<details className="inspect-details-27" open><summary>Card effect</summary><p className="vb-effect">{selectedRecord.description}</p></details></>:<p>No exact catalog match.</p>}</div></>:<div className="vb-inspector-empty"><span className="vb-empty-symbol" aria-hidden="true">◇</span><h3>Select a card</h3><p className="muted">Card effects, copy counts and draw probabilities appear here.</p></div>}<details className="vb-source"><summary>Card data & legality</summary><p className="muted">YGOPRODeck · {artSet.size} local images cached. Current Master Duel banlist is not enforced.</p></details></aside>
    </div>
    </>}
  </div>
}
