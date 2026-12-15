import { useState } from 'react'
import type { Deck } from '../model/deck'
import { deckSize, extraDeckSize } from '../model/deck'
import { METRICS, ratioSweep, valuesFor } from '../optimization/search'
import type { MetricKey } from '../optimization/search'
import { metricGuide } from '../workspace/metricGuide'
import type { LibraryCard } from './catalog'
import { lookupLibrary } from './deckBridge'
import { CardFace } from './CardFace'
import { auditHand, canAnalyze, deckChanges, physicalDeck, sampleHand } from './builderOperations'
import type { PhysicalCard } from './builderOperations'

type ArtProps={index:ReadonlyMap<string,LibraryCard|null>;art:ReadonlySet<number>}
const fmt=(v:number|null,percent=false)=>v===null?'Unassigned':percent?`${(v*100).toFixed(2)}%`:v.toFixed(2)
const yes=(v:boolean|null)=>v===null?'Unknown':v?'Yes':'No'
export function HandLab({deck,index,art}:{deck:Deck}&ArtProps){
  const [cards,setCards]=useState<PhysicalCard[]>([])
  const [locks,setLocks]=useState<number[]>([])
  const [notes,setNotes]=useState('')
  const [outcome,setOutcome]=useState('unrated')
  const [records,setRecords]=useState<{cards:string[];outcome:string;notes:string;conditioned:boolean}[]>([])
  const [conditioned,setConditioned]=useState(false)
  const valid=canAnalyze(deck,5)
  const audit=cards.length&&valid?auditHand(deck,cards):null
  function draw(size:number,keep:number[]=[]){
    setCards(sampleHand(physicalDeck(deck),size,cards,keep));setLocks(keep);setNotes('');setOutcome('unrated');setConditioned(keep.length>0)
  }
  function sixth(){setCards(sampleHand(physicalDeck(deck),6,cards,[0,1,2,3,4]));setNotes('');setOutcome('unrated')}
  function exportRecords(){const url=URL.createObjectURL(new Blob([JSON.stringify({deck,records},null,2)],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download='decklab-hand-tests.json';link.click();URL.revokeObjectURL(url)}
  return <section className="panel bt-panel"><div className="vb-heading"><div><h2>Test opening hands</h2><p className="muted">Draw real physical copies, lock cards to explore scenarios, then record your own playability assessment.</p></div><button className="primary" disabled={!valid} onClick={()=>draw(5)}>New five-card hand</button></div>
    {!valid&&<p className="notice warn">A valid deck with at least five Main Deck cards is required.</p>}
    {cards.length>0&&valid&&<><div className="bt-hand">{cards.map((c,i)=><div key={`${i}:${c.id}`} className={locks.includes(i)?'bt-locked':''}><CardFace key={c.id} name={c.name} card={lookupLibrary(index,c.name)} art={art}/><label className="vb-check"><input type="checkbox" checked={locks.includes(i)} onChange={e=>setLocks(old=>e.target.checked?[...old,i]:old.filter(j=>j!==i))}/>{i===5?'6th card · lock':'Lock'}</label></div>)}</div><div className="actions wrap"><button onClick={()=>draw(cards.length,locks)}>Redraw unlocked</button><button disabled={cards.length!==5||deckSize(deck)<6} onClick={sixth}>Draw sixth card</button><button onClick={()=>setLocks([])}>Unlock all</button></div><p className="muted">{conditioned?'Conditioned sample: locked cards were forced to remain.':'Random sample without replacement.'} Sixth card is never counted as turn-zero disruption.</p></>}
    {audit&&<><div className="bt-stats">{[['Starter opened',yes(audit.starters)],['Hand trap opened',yes(audit.handTraps)],['Board breaker opened',yes(audit.breakers)],['Extra duplicate copies',String(audit.duplicates)],['Engine points',fmt(audit.engine)],['Non-engine points',fmt(audit.nonEngine)],['Turn-zero points',fmt(audit.turnZero)],['Brick burden',fmt(audit.brick)]].map(([label,value])=><div key={label}><small>{label}</small><b>{value}</b></div>)}</div><p>{audit.failedGarnets.length?`Required deck targets missing: ${audit.failedGarnets.join(', ')}`:audit.unknownGarnets.length?'Garnet status incomplete.':'All declared deck targets remain available.'}</p><details><summary>Audit card assignments</summary><div className="table-scroll"><table><thead><tr><th>Card</th><th>Roles</th><th>First / extra points</th><th>Brick severity</th></tr></thead><tbody>{cards.map((c,i)=><tr key={c.id}><td>{i+1}. {c.name}</td><td>{c.assignment.roles?.join(', ')??'Unassigned'}</td><td>{c.assignment.firstCopyUtility??'—'} / {c.assignment.additionalCopyUtility??'—'}</td><td>{c.assignment.brickSeverity??'—'}</td></tr>)}</tbody></table></div></details><div className="bt-record"><label>Your assessment<select value={outcome} onChange={e=>setOutcome(e.target.value)}><option value="unrated">Not rated</option><option value="playable">Playable</option><option value="conditional">Conditional</option><option value="unplayable">Unplayable</option></select></label><label>Notes<textarea value={notes} onChange={e=>setNotes(e.target.value)} placeholder="What can this hand do? What stops it?"/></label><button onClick={()=>setRecords(old=>[...old,{cards:cards.map(c=>c.name),outcome,notes,conditioned}])}>Record hand</button></div></>}
    <div className="vb-heading"><h3>Session log · {records.length}</h3><button disabled={!records.length} onClick={exportRecords}>Export log</button></div><p className="muted">Session-only records; export before leaving. Rated and conditioned samples are not win-rate estimates.</p>{records.slice(-5).reverse().map((r,i)=><p className="bt-log" key={i}><b>{r.outcome}{r.conditioned?' · conditioned':''}</b> {r.cards.join(' · ')}{r.notes&&<small>{r.notes}</small>}</p>)}
  </section>
}
export function BuildCompare({deck,baseline,builds,index,art,hand}:{deck:Deck;baseline:Deck|null;builds:{id:number;deck:Deck}[];hand:5|6}&ArtProps){
  const [choice,setChoice]=useState(baseline?'baseline':builds[0]?String(builds[0].id):'')
  const before=choice==='baseline'?baseline:builds.find(b=>String(b.id)===choice)?.deck??null
  const changes=before?deckChanges(before,deck):[]
  const a=before&&canAnalyze(before,hand)?valuesFor(before,hand):null,b=canAnalyze(deck,hand)?valuesFor(deck,hand):null
  return <section className="panel bt-panel"><h2>Compare builds</h2><p className="muted">Read-only comparison against a saved build or frozen baseline. Nothing changes in your deck.</p><label>Compare current deck against<select value={choice} onChange={e=>setChoice(e.target.value)}><option value="">Choose reference</option>{baseline&&<option value="baseline">Frozen baseline · {baseline.name}</option>}{builds.map(x=><option key={x.id} value={x.id}>{x.deck.name}</option>)}</select></label>{!before?<p className="empty">Capture a baseline or create another saved build first.</p>:<><div className="bt-stats"><div><small>Reference Main / Extra</small><b>{deckSize(before)} / {extraDeckSize(before)}</b></div><div><small>Current Main / Extra</small><b>{deckSize(deck)} / {extraDeckSize(deck)}</b></div><div><small>Changed names</small><b>{changes.length}</b></div></div><h3>Card changes</h3>{!changes.length&&<p className="muted">No quantity changes. Strategic assignments may still differ.</p>}<div className="bt-diff">{changes.map(c=><div key={`${c.zone}:${c.name}`}><CardFace name={c.name} card={lookupLibrary(index,c.name)} art={art}/><small>{c.zone} · {c.before} → {c.after}</small><b className={c.delta>0?'bt-add':'bt-remove'}>{c.delta>0?'+':''}{c.delta}</b></div>)}</div><h3>Statistical changes · {hand} cards</h3><div className="table-scroll"><table><thead><tr><th>Metric</th><th>Reference</th><th>Current</th><th>Change</th></tr></thead><tbody>{METRICS.map(m=>{const x=a?.[m.key]??null,y=b?.[m.key]??null,d=x===null||y===null?null:y-x;return <tr key={m.key}><td title={metricGuide[m.key].help}>{metricGuide[m.key].label}</td><td>{fmt(x,m.percent)}</td><td>{fmt(y,m.percent)}</td><td>{d===null?'—':`${d>0?'+':''}${(d*(m.percent?100:1)).toFixed(2)}${m.percent?' pp':''}`}</td></tr>})}</tbody></table></div></> }</section>
}
export function QuickRatios({deck,name,hand,onChange}:{deck:Deck;name:string;hand:5|6;onChange:(d:Deck)=>void}){
  const [metric,setMetric]=useState<MetricKey>('independentStarterAccess')
  const [replace,setReplace]=useState('')
  const selected=deck.cards.find(c=>c.name===name)
  const replacement=deck.cards.some(c=>c.name===replace&&c.name!==name)?replace:undefined
  const m=METRICS.find(m=>m.key===metric)!
  if(!selected||!canAnalyze(deck,hand))return null
  const rows=ratioSweep(deck,hand,name,replacement)
  return <details className="vb-draw-preview"><summary>Compare this card's ratios</summary><p className="muted">Preview 0–3 copies; apply only a valid proposal. No automatic changes.</p><label>Metric<select value={metric} onChange={e=>setMetric(e.target.value as MetricKey)}>{METRICS.map(x=><option key={x.key} value={x.key}>{metricGuide[x.key].label}</option>)}</select></label><label>Swap with (optional)<select value={replacement??''} onChange={e=>setReplace(e.target.value)}><option value="">Change deck size</option>{deck.cards.filter(c=>c.name!==name).map(c=><option key={c.name}>{c.name}</option>)}</select></label><div className="bt-ratios">{rows.map(r=><div key={r.quantity}><span>{r.quantity}× · {r.size} cards</span><b>{fmt(r.candidate?.values[metric]??null,m.percent)}</b><button disabled={!r.candidate||!!r.violations.length||r.quantity===selected.quantity} onClick={()=>{if(r.candidate&&!r.violations.length)onChange(r.candidate.deck)}}>{r.quantity===selected.quantity?'Current':'Apply'}</button>{r.violations.length>0&&<small>{r.violations.join('; ')}</small>}</div>)}</div></details>
}
