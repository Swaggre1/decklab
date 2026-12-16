import { useEffect, useRef, useState } from 'react'
import { Disclosure, GuideText } from './Guide'
import { metricGuide } from './metricGuide'
import { Tradeoffs } from './Tradeoffs'
import type { Deck, GroupConstraint } from '../model/deck'
import { deckSize } from '../model/deck'
import { METRICS, MAX_CONFIGURATIONS, configurationCount, ratioSweep, valuesFor } from '../optimization/search'
import type { MetricKey, Requirement, SearchOptions, SearchResult, Values } from '../optimization/search'
const format=(v:number|null|undefined,pct=false)=>v==null?'—':pct?`${(100*v).toFixed(2)}%`:v.toFixed(3)
type RuleMode='off'|'maintain'|'custom'
type Rule={mode:RuleMode;value:string}
type WorkerMessage={type:'progress';done:number;total:number}|{type:'result';result:SearchResult}|{type:'error';message:string}
export function Optimization({deck,hand,onSave,onGroups}:{deck:Deck;hand:5|6;onSave:(d:Deck)=>void;onGroups:(groups:GroupConstraint[])=>void}) {
  const [mode,setMode]=useState<'sweep'|'search'>('search')
  const [objective,setObjective]=useState<MetricKey>('turnZeroNonEngineUtility')
  const [secondary,setSecondary]=useState<MetricKey|''>('')
  const [selected,setSelected]=useState(deck.cards[0]?.name??'')
  const [replacement,setReplacement]=useState('')
  const [adjustable,setAdjustable]=useState<string[]>([])
  const [bounds,setBounds]=useState<Record<string,{min:number;max:number}>>({})
  const [filter,setFilter]=useState('')
  const [selectedOnly,setSelectedOnly]=useState(false)
  const [minSize,setMinSize]=useState('40'),[maxSize,setMaxSize]=useState('60')
  const [sizeMode,setSizeMode]=useState('range')
  const [rules,setRules]=useState<Partial<Record<MetricKey,Rule>>>({independentStarterAccess:{mode:'maintain',value:''},engineUtility:{mode:'maintain',value:''},combinedGarnetAvailability:{mode:'maintain',value:''}})
  const [result,setResult]=useState<SearchResult|null>(null)
  const [running,setRunning]=useState(false),[done,setDone]=useState(0),[error,setError]=useState('')
  const [group,setGroup]=useState(''),[groupCopies,setGroupCopies]=useState('0'),[groupNames,setGroupNames]=useState('0')
  const worker=useRef<Worker|null>(null)
  useEffect(()=>()=>{worker.current?.terminate()},[])
  const current=valuesFor(deck,hand)
  const searchSource:Deck={...deck,cards:deck.cards.map(c=>adjustable.includes(c.name)&&bounds[c.name]?{...c,minCopies:bounds[c.name].min,maxCopies:bounds[c.name].max}:c)}
  const total=configurationCount(searchSource,adjustable)
  const eligible=deck.cards.filter(c=>c.minCopies<c.maxCopies)
  const unknownProtected=METRICS.filter(m=>rules[m.key]?.mode==='maintain'&&current[m.key]===null)
  const canRun=!running&&adjustable.length>0&&total<=MAX_CONFIGURATIONS&&current[objective]!==null&&unknownProtected.length===0
  function selectCards(names:string[]){setAdjustable(names);clear()}
  function changeBound(name:string,side:'min'|'max',value:number){
    const card=deck.cards.find(c=>c.name===name)
    if(!card)return
    const old=bounds[name]??{min:card.minCopies,max:card.maxCopies}
    const next=side==='min'?{min:value,max:Math.max(old.max,value)}:{min:Math.min(old.min,value),max:value}
    setBounds({...bounds,[name]:next});clear()
  }
  const metric=METRICS.find(m=>m.key===objective)!
  const protectedKeys=METRICS.filter(m=>rules[m.key] && rules[m.key]?.mode!=='off')
  const rows=mode==='sweep'&&selected?ratioSweep(deck,hand,selected,replacement||undefined):[]
  function clear(){setResult(null);setError('');setDone(0)}
  function stop(){worker.current?.terminate();worker.current=null;setRunning(false)}
  function run(){
    clear()
    try{
      const requirements:Requirement[]=[]
      for(const m of METRICS){
        const rule=rules[m.key]
        if(!rule||rule.mode==='off')continue
        const threshold=rule.mode==='maintain'?current[m.key]:rule.value.trim()===''?null:Number(rule.value)/(m.percent?100:1)
        if(threshold===null||!Number.isFinite(threshold)||threshold<0||(m.percent&&threshold>1))throw new Error(`Provide a valid threshold for ${metricGuide[m.key].label}; assign missing metadata to maintain its baseline.`)
        requirements.push({key:m.key,threshold,direction:m.minimize?'at-most':'at-least'})
      }
      if(!adjustable.length)throw new Error('Select at least one adjustable card.')
      if(!minSize.trim()||!maxSize.trim()||!Number.isInteger(Number(minSize))||!Number.isInteger(Number(maxSize))||Number(minSize)<40||Number(maxSize)>60||Number(minSize)>Number(maxSize))throw new Error('Choose deck size bounds between 40 and 60.')
      if(total>MAX_CONFIGURATIONS)throw new Error('Search space exceeds the current limit.')
      const options:SearchOptions={adjustable,minSize:Number(minSize),maxSize:Number(maxSize),objective,requirements,secondary:secondary||undefined}
      const w=new Worker(new URL('../optimization/search.worker.ts',import.meta.url),{type:'module'})
      worker.current=w;setRunning(true)
      w.onmessage=(e:MessageEvent<WorkerMessage>)=>{
        const msg=e.data
        if(msg.type==='progress'){setDone(msg.done);return}
        if(msg.type==='result')setResult(msg.result)
        else setError(msg.message)
        stop()
      }
      w.onerror=e=>{setError(e.message||'Search worker failed');stop()}
      w.postMessage({deck:searchSource,hand,options})
    }catch(e){stop();setError(String(e))}
  }
  function saveCandidate(next:Deck){onSave({...next,cards:next.cards.map((c,i)=>({...c,minCopies:deck.cards[i].minCopies,maxCopies:deck.cards[i].maxCopies})),name:`${deck.name} (${mode==='sweep'?'ratio test':'optimized'})`})}
  function addGroup(){
    const name=group.trim(),copies=Number(groupCopies),names=Number(groupNames)
    if(!name||!groupCopies.trim()||!groupNames.trim()||![copies,names].every(n=>Number.isInteger(n)&&n>=0&&n<=60)){setError('Enter a group name and whole-number minimums from 0 to 60.');return}
    clear();onGroups([...deck.groupConstraints.filter(g=>g.group!==name),{group:name,minCopies:copies,minDistinctNames:names}]);setGroup('');setGroupCopies('0');setGroupNames('0')
  }
  function comparison(values:Values){return <div className="table-scroll"><table><thead><tr><th>Metric</th><th>Current</th><th>Proposed</th><th>Change</th></tr></thead><tbody>{METRICS.map(m=>{const a=current[m.key],b=values[m.key];return <tr key={m.key}><td>{metricGuide[m.key].label}</td><td>{format(a,m.percent)}</td><td>{format(b,m.percent)}</td><td>{a===null||b===null?'—':m.percent?`${((b-a)*100).toFixed(2)} pp`:(b-a).toFixed(3)}</td></tr>})}</tbody></table></div>}
  return <div className="analytics-page optimization-page">
    <section className="panel opt-intro"><div><h2>Optimize your deck</h2><p className="muted">{hand}-card analysis · Original deck stays unchanged.</p></div><div className="segmented"><button disabled={running} className={mode==='sweep'?'active':''} onClick={()=>{setMode('sweep');clear()}}>Compare one card</button><button disabled={running} className={mode==='search'?'active':''} onClick={()=>{setMode('search');clear()}}>Optimize deck</button></div></section>
    {error&&<div className="notice error" role="alert">{error}</div>}
    {mode==='sweep'?<><section className="panel opt-form"><div className="section-head"><h2>What happens if I change this card’s ratio?</h2></div><div className="opt-fields"><label>Card to vary<select value={selected} onChange={e=>{setSelected(e.target.value);if(replacement===e.target.value)setReplacement('')}}>{deck.cards.map(c=><option key={c.name}>{c.name}</option>)}</select></label><label>Replace copies of <select value={replacement} onChange={e=>setReplacement(e.target.value)}><option value="">None — vary deck size</option>{deck.cards.filter(c=>c.name!==selected).map(c=><option key={c.name}>{c.name}</option>)}</select></label><label>Statistic to compare<select value={objective} onChange={e=>setObjective(e.target.value as MetricKey)}>{METRICS.map(m=><option key={m.key} value={m.key}>{metricGuide[m.key].label}</option>)}</select></label></div><p className="analytics-note">Choose no replacement to let deck size change. To hold deck size constant, select another card to exchange copies with. Invalid ratios cannot be saved.</p><GuideText>{metricGuide[objective].help}</GuideText></section>
    <section className="panel"><div className="section-head"><h2>{metricGuide[objective].label}</h2><span className="muted">Current: {format(current[objective],metric.percent)}</span></div><div className="opt-bars">{rows.map(r=>{const v=r.candidate?.values[objective];const max=Math.max(0.0001,...rows.map(x=>x.candidate?.values[objective]??0));return <div className="opt-bar-row" key={r.quantity}><b>{r.quantity}×</b><div className="opt-bar-track"><div style={{width:`${100*(v??0)/max}%`}}/></div><span>{format(v,metric.percent)}</span></div>})}</div><div className="table-scroll"><table><thead><tr><th>Copies</th><th>Deck size</th><th>{metricGuide[objective].label}</th><th>Constraints</th><th>Action</th></tr></thead><tbody>{rows.map(r=><tr key={r.quantity}><td>{r.quantity}</td><td>{r.size}</td><td>{format(r.candidate?.values[objective],metric.percent)}</td><td>{r.violations.length?r.violations.join('; '):'Satisfied'}</td><td><button disabled={!r.candidate||r.violations.length>0} onClick={()=>{if(r.candidate)saveCandidate(r.candidate.deck)}}>Save build</button></td></tr>)}</tbody></table></div><Disclosure title="Compare every statistic" subtitle="All ten metrics for each possible ratio"><div className="table-scroll"><table><thead><tr><th>Copies</th>{METRICS.map(m=><th key={m.key}>{metricGuide[m.key].label}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.quantity}><td>{r.quantity}</td>{METRICS.map(m=><td key={m.key}>{format(r.candidate?.values[m.key],m.percent)}</td>)}</tr>)}</tbody></table></div></Disclosure></section></>:<>
    <section className="panel quick-run"><div><h2>{running?'Searching…':'Ready to search'}</h2><p className="muted">{adjustable.length} adjustable names · {total.toLocaleString()} possible configurations{total>MAX_CONFIGURATIONS?' · Too many: narrow the ranges or select fewer cards.':''}{!adjustable.length?' · Select cards above.':''}{current[objective]===null?' · Objective requires assignments.':''}</p>{running&&<progress max={total} value={done}/>}</div><div className="actions"><button disabled={!canRun} className="primary" onClick={run}>Find better ratios</button>{running&&<button onClick={()=>{stop();setError('Search cancelled; no partial result was retained.')}}>Cancel</button>}</div></section>
    <div className="quick-optimizer">
      <div className="quick-settings">
        <section className="panel quick-goal"><h2>1. Choose a goal</h2><fieldset disabled={running}><label>Improve<select value={objective} onChange={e=>{setObjective(e.target.value as MetricKey);if(e.target.value===secondary)setSecondary('');clear()}}>{METRICS.map(m=><option key={m.key} value={m.key}>{m.minimize?'Reduce':'Increase'} {metricGuide[m.key].label.toLowerCase()}</option>)}</select></label><p className="muted">{metricGuide[objective].help}</p><label>Deck size<select value={sizeMode} onChange={e=>{setSizeMode(e.target.value);if(e.target.value==='fixed'){setMinSize(String(deckSize(deck)));setMaxSize(String(deckSize(deck)))}else if(e.target.value==='range'){setMinSize('40');setMaxSize('60')}clear()}}><option value="range">Allow 40–60 cards</option><option value="fixed">Keep {deckSize(deck)} cards</option><option value="custom">Custom range</option></select></label>{sizeMode==='custom'&&<div className="opt-fields"><label>Minimum<input type="number" min="40" max="60" value={minSize} onChange={e=>{setMinSize(e.target.value);clear()}}/></label><label>Maximum<input type="number" min="40" max="60" value={maxSize} onChange={e=>{setMaxSize(e.target.value);clear()}}/></label></div>}</fieldset></section>
        <section className="panel quick-protect"><h2>2. Keep these statistics</h2><p className="muted">Checked values cannot get worse.</p>{(['independentStarterAccess','engineUtility','combinedGarnetAvailability'] as const).map(key=><label key={key} className="quick-check"><input type="checkbox" disabled={running} checked={rules[key]?.mode!=='off'&&!!rules[key]} onChange={e=>{setRules({...rules,[key]:{mode:e.target.checked?'maintain':'off',value:''}});clear()}}/><span>{metricGuide[key].label}{rules[key]?.mode==='custom'?' (custom)':''}</span><b>{format(current[key],METRICS.find(m=>m.key===key)?.percent)}</b></label>)}{unknownProtected.length>0&&<p className="notice warn">Some protected statistics are unknown. Complete their card assignments or uncheck them.</p>}</section>
      </div>
      <section className="panel quick-cards"><div className="section-head"><h2>3. Pick the cards to change</h2><span className="muted">{adjustable.length} selected</span></div><p className="muted">Everything else stays exactly as it is. Narrow the permitted ranges right here.</p><div className="quick-card-tools"><input aria-label="Filter adjustable cards" placeholder="Find a card…" value={filter} onChange={e=>setFilter(e.target.value)}/><button disabled={running} onClick={()=>{selectCards(eligible.filter(c=>c.utilityCategory==='non-engine').map(c=>c.name));setSelectedOnly(true)}}>Select non-engine</button><button disabled={running} onClick={()=>{selectCards([...new Set([...adjustable,...eligible.filter(c=>(c.requiredInDeck??0)>0).map(c=>c.name)])]);setSelectedOnly(false)}}>Include deck targets</button><button disabled={running} onClick={()=>{selectCards([]);setSelectedOnly(false)}}>Clear</button><label className="quick-toggle"><input type="checkbox" checked={selectedOnly} onChange={e=>setSelectedOnly(e.target.checked)}/>Selected only</label></div><div className="table-scroll quick-card-table"><table><thead><tr><th>Change?</th><th>Card</th><th>Current</th><th>Try from</th><th>To</th></tr></thead><tbody>{deck.cards.filter(c=>(!selectedOnly||adjustable.includes(c.name))&&c.name.toLowerCase().includes(filter.toLowerCase())).map(c=>{const chosen=adjustable.includes(c.name),range=bounds[c.name]??{min:c.minCopies,max:c.maxCopies},choices=Array.from({length:c.maxCopies-c.minCopies+1},(_,i)=>i+c.minCopies);return <tr key={c.name} className={chosen?'quick-selected':''}><td><input aria-label={`Adjust ${c.name}`} type="checkbox" disabled={running||c.minCopies===c.maxCopies} checked={chosen} onChange={e=>selectCards(e.target.checked?[...adjustable,c.name]:adjustable.filter(n=>n!==c.name))}/></td><td>{c.name}{c.quantity===0&&<small> · Candidate</small>}</td><td>{c.quantity}</td>{(['min','max'] as const).map(side=><td key={side}><select aria-label={`${c.name} ${side}`} disabled={running||!chosen} value={range[side]} onChange={e=>changeBound(c.name,side,Number(e.target.value))}>{choices.map(q=><option key={q} value={q}>{q}</option>)}</select></td>)}</tr>})}</tbody></table></div><p className="muted">Ranges can be narrowed within the saved copy limits. To widen a saved limit, edit its card assignment.</p></section>
    </div>

    <details className="panel quick-advanced"><summary>Advanced search settings</summary><div className="opt-fields"><label>Optional trade-off metric<select disabled={running} value={secondary} onChange={e=>{setSecondary(e.target.value as MetricKey|'');clear()}}><option value="">None — find one best build</option>{METRICS.filter(m=>m.key!==objective).map(m=><option key={m.key} value={m.key}>{metricGuide[m.key].label}</option>)}</select></label></div><Disclosure title="Advanced statistical thresholds" subtitle={`${protectedKeys.length} active protections`}><p className="analytics-note">Maintain uses the current deck's unrounded value. Custom probability thresholds are entered as percentages; brick burden is an upper limit, other metrics are lower limits.</p><div className="table-scroll"><table><thead><tr><th>Metric</th><th>Current</th><th>Requirement</th><th>Custom threshold</th></tr></thead><tbody>{METRICS.map(m=>{const rule=rules[m.key]??{mode:'off',value:''};return <tr key={m.key}><td>{metricGuide[m.key].label}</td><td>{format(current[m.key],m.percent)}</td><td><select disabled={running} aria-label={`${metricGuide[m.key].label} requirement`} value={rule.mode} onChange={e=>{setRules({...rules,[m.key]:{...rule,mode:e.target.value as RuleMode}});clear()}}><option value="off">None</option><option value="maintain">Maintain or improve</option><option value="custom">{m.minimize?'At most':'At least'}</option></select></td><td>{rule.mode==='custom'&&<input aria-label={`${metricGuide[m.key].label} threshold`} type="number" min="0" max={m.percent?100:undefined} step="any" disabled={running} value={rule.value} onChange={e=>{setRules({...rules,[m.key]:{...rule,value:e.target.value}});clear()}}/>}</td></tr>})}</tbody></table></div></Disclosure><Disclosure title="Engine package requirements" subtitle={`${deck.groupConstraints.length} package constraints`}><p className="analytics-note">Groups match the exact engine package text in Deck builder. Every declared required-in-deck count is also a hard minimum.</p>{deck.groupConstraints.map(g=><div className="opt-group" key={g.group}><span>{g.group}: {g.minCopies} copies · {g.minDistinctNames} names minimum</span><button disabled={running} onClick={()=>{clear();onGroups(deck.groupConstraints.filter(x=>x.group!==g.group))}}>Remove</button></div>)}<fieldset disabled={running}><div className="opt-fields"><label>Group name<input value={group} onChange={e=>setGroup(e.target.value)} placeholder="Core"/></label><label>Minimum copies<input type="number" min="0" max="60" value={groupCopies} onChange={e=>setGroupCopies(e.target.value)}/></label><label>Minimum names<input type="number" min="0" max="60" value={groupNames} onChange={e=>setGroupNames(e.target.value)}/></label><button onClick={addGroup}>Add / update group</button></div></fieldset></Disclosure></details>
    {result&&<section className="panel"><div className="section-head"><h2>Search results</h2><span className="muted">{result.optimal?'Optimal within selected bounds':result.unknown?'Optimality not proven: missing metadata':'Complete enumeration'}</span></div><p className="analytics-note">{result.evaluated.toLocaleString()} / {result.total.toLocaleString()} configurations accounted for · {result.pruned.toLocaleString()} skipped by deck-size bounds · {result.analyzed.toLocaleString()} statistically evaluated · {result.feasible.toLocaleString()} known feasible · {result.unknown.toLocaleString()} unknown</p>{result.best?<><div className="opt-result"><div><span className="eyebrow">{metricGuide[objective].label}</span><h2>{format(current[objective],metric.percent)} → {format(result.best.values[objective],metric.percent)}</h2><p className="muted">{result.best.changes===0?'No improvement found within the selected settings.':`${result.best.changes} copy changes`} · {deckSize(result.best.deck)} cards · All declared constraints passed.</p></div><button className="primary" disabled={result.best.changes===0} onClick={()=>{if(result.best)saveCandidate(result.best.deck)}}>Save as new build</button></div><div className="table-scroll"><table><thead><tr><th>Card change</th><th>Current</th><th>Proposed</th></tr></thead><tbody>{result.best.deck.cards.map((c,i)=>({c,old:deck.cards[i]})).filter(({c,old})=>c.quantity!==old.quantity).map(({c,old})=><tr key={c.name}><td>{c.name}</td><td>{old.quantity}</td><td>{c.quantity}</td></tr>)}</tbody></table></div><div className="quick-result-protections">{protectedKeys.map(m=><div key={m.key}><span>{metricGuide[m.key].label}</span><b>{format(current[m.key],m.percent)} → {format(result.best?.values[m.key],m.percent)}</b></div>)}</div><Disclosure title="Full before-and-after statistics" subtitle="All ten metrics, including those not optimized">{comparison(result.best.values)}</Disclosure></>:<p className="empty">{result.unknown?'No verified feasible configuration. Some configurations could not be assessed.':'No feasible configuration within the selected bounds.'}</p>}</section>}
    {result&&<Tradeoffs source={deck} hand={hand} result={result} objective={objective} secondary={secondary} onSave={saveCandidate}/>}
    </>}
    <p className="muted">Optimization compares declared metrics, not actual combo success or win rate. Search is limited to the chosen card pool and bounds.</p>
  </div>
}
