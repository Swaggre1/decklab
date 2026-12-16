import { useMemo, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { analyzeDeck } from './math/analysis'
import type { Metric } from './math/analysis'
import { createCard, createDeck, deckSize, missingAssignments, ROLES, validateDeck } from './model/deck'
import type { CardAssignment, CardRole, Deck } from './model/deck'
import { exportAnnotatedDeck, exportPlainDeck } from './io/deckFiles'
import { importAnyDeck } from './io/importAnyDeck'
import { createDemoDeck } from './workspace/demo'
import { activeBuild, addBuild, captureBaseline, createWorkspace, deleteActive, duplicateActive, exportWorkspace, importWorkspace, loadWorkspace, restoreOriginal, saveWorkspace, selectBuild, updateActive } from './workspace/workspace'
import type { Workspace } from './workspace/workspace'
import { Analytics } from './workspace/Analytics'
import { Optimization } from './workspace/Optimization'
import { Disclosure, GuideText } from './workspace/Guide'
import { emptyHistory, recordEdit, undoEdit, redoEdit } from './library/editHistory'
import type { EditHistory } from './library/editHistory'
import { VisualBuilder } from './library/VisualBuilder'
import { Research } from './competitive/Research'
import { Journal } from './competitive/Journal'
import { emptyProject, mergeReferences, transferCopy } from './competitive/model'
import { Discovery, GlobalSearch } from './discovery/Discovery'
import type { Destination } from './discovery/Discovery'
import { recognizeStaples } from './analysis/handLab'
import { applyRoles } from './analysis/roleProfile'
import { PracticalAnalysis } from './analysis/PracticalAnalysis'
import { defaultPracticalSettings, inferredArchetype } from './analysis/practical'
import type { PracticalSettings } from './analysis/practical'
import { useMdmFeed } from './competitive/useMdmFeed'
import { useDiscoveryLibrary } from './discovery/useDiscoveryLibrary'
import './App.css'
import './discovery/frontend.css'

type Tab = 'discover' | 'visual' | 'overview' | 'assignments' | 'reliability' | 'quality' | 'optimization' | 'research' | 'journal'
const tabNames: Record<Tab,string> = {discover:'Discover',visual:'Deck builder',assignments:'Card assignments',overview:'Overview',reliability:'Consistency',quality:'Hand quality',optimization:'Optimizer',research:'Research',journal:'Journal'}
const weights = Array.from({ length: 11 }, (_, i) => i / 2)
const counts = [0, 1, 2, 3]
const human = (s: string) => s.replaceAll('-', ' ').replace(/\b\w/g, c => c.toUpperCase())
const fmt = (n: number | null | undefined, percentage = false) => n == null ? '—' : percentage ? `${(100 * n).toFixed(2)}%` : n.toFixed(3)
function NumberSelect({ value, options, onChange, unknown = false, label }: { value: number | null; options: number[]; onChange: (value: number | null) => void; unknown?: boolean; label: string }) {
  return <select aria-label={label} value={value ?? ''} onChange={e => onChange(e.target.value === '' ? null : Number(e.target.value))}>
    {unknown && <option value="">Unassigned</option>}
    {options.map(n => <option key={n} value={n}>{n}</option>)}
  </select>
}
const tabGuide: Record<Tab,string> = {
  discover:'Discover cards and archetypes.',
  visual:'Build your deck directly from the card library. The same saved deck powers all analytical tools.',
  assignments:'Import a list, then tell DeckLab what each card does. The analysis uses these assignments, not card text.',
  overview:'Check the main probabilities and compare changes against your baseline.',
  reliability:'Find out how often you open starters, draw bricks or lose required deck targets.',
  quality:'See what your opening hand contains and define what a good hand means to you.',
  optimization:'Compare ratios or search for a better build while preserving the statistics that matter.',
  research:'Research published decklists.',journal:'Keep a competitive notebook.'
}
function Stat({ title, metric, percentage, description }: { title: string; metric: Metric; percentage?: boolean; description: string }) {
  return <article className="stat"><span className="eyebrow">{title}</span><strong>{fmt(metric.value, percentage)}</strong><p>{description}</p>{percentage && metric.value !== null && <div className="stat-meter" aria-hidden="true"><span style={{width:`${metric.value*100}%`}}/></div>}
    {metric.value === null && <details><summary>{metric.missing.length ? `${metric.missing.length} card assignment(s) needed` : 'Unavailable'}</summary>{metric.missing.length > 0 && <p>{metric.missing.join(', ')}</p>}</details>}
  </article>
}
function download(filename: string, contents: string) {
  const url = URL.createObjectURL(new Blob([contents], { type: 'text/plain;charset=utf-8' }))
  const link = document.createElement('a'); link.href = url; link.download = filename
  document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000)
}
function App() {
  const [initial] = useState(() => {
    try { return loadWorkspace(window.localStorage) }
    catch (e) { return { workspace: createWorkspace(), problem: `Local storage unavailable: ${String(e)}` } }
  })
  const [workspace, setWorkspace] = useState(initial.workspace)
  const latestWorkspace = useRef(initial.workspace)
  const [histories,setHistories] = useState<Record<number,EditHistory>>({})
  const history = histories[workspace.activeId] ?? emptyHistory()
  const [blocked, setBlocked] = useState(Boolean(initial.problem))
  const [storageStatus, setStorageStatus] = useState(initial.problem ?? 'Local saving ready.')
  const [saved, setSaved] = useState(!initial.problem)
  const build = activeBuild(workspace)
  const project = build.project ?? emptyProject()
  const deck = build.deck
  const hand = workspace.hand
  const dark = workspace.dark
  function commit(next: Workspace, override = false) {
    latestWorkspace.current = next
    setWorkspace(next)
    if (blocked && !override) { setSaved(false); return }
    try {
      saveWorkspace(window.localStorage, next)
      setBlocked(false); setSaved(true); setStorageStatus('Saved locally on this browser.')
    } catch (e) {
      setSaved(false); setStorageStatus(`Not saved: ${String(e)}. The last valid local save is unchanged.`)
    }
  }
  function setDeck(update: (previous: Deck) => Deck) {
    const current=latestWorkspace.current, before=activeBuild(current).deck, next=update(before), id=current.activeId
    if (JSON.stringify(before)===JSON.stringify(next)) return
    setHistories(old=>({...old,[id]:recordEdit(old[id]??emptyHistory(),before,next)}))
    commit(updateActive(current,{deck:next}))
  }
  function moveHistory(direction:'undo'|'redo') {
    const current=latestWorkspace.current, id=current.activeId
    const result=(direction==='undo'?undoEdit:redoEdit)(histories[id]??emptyHistory(),activeBuild(current).deck)
    if(!result)return
    setHistories(old=>({...old,[id]:result.history}));commit(updateActive(current,{deck:result.deck}));setError('')
  }
  function setHand(h: 5 | 6) { commit({ ...latestWorkspace.current, hand: h }) }
  function setDark(value: boolean) { commit({ ...latestWorkspace.current, dark: value }) }
  const [tab, setTab] = useState<Tab>('discover')
  const [practicalSettings,setPracticalSettings]=useState<Record<number,PracticalSettings>>({})
  const [destination,setDestination]=useState<Destination>({kind:'home'})
  const library=useDiscoveryLibrary()
  const feed=useMdmFeed()
  const references=useMemo(()=>{const ids=new Set(feed.references.map(f=>f.id));return [...feed.references,...(workspace.research??[]).filter(r=>!ids.has(r.id))]},[feed.references,workspace.research])
  const [discoveryTrail,setDiscoveryTrail]=useState<Destination[]>([])
  const [discoveryReturn,setDiscoveryReturn]=useState<Tab|null>(null)
  function navigate(d:Destination){
    if(d.kind==='home'||d.kind==='top'){setDiscoveryTrail([]);setDiscoveryReturn(null)}
    else if(tab!=='discover'){setDiscoveryReturn(tab);setDiscoveryTrail([])}
    else if(JSON.stringify(d)!==JSON.stringify(destination))setDiscoveryTrail(old=>[...old.slice(-19),destination])
    setDestination(d);setTab('discover')
  }
  function backDiscovery(){const previous=discoveryTrail.at(-1);if(!previous&&discoveryReturn){setTab(discoveryReturn);setDiscoveryReturn(null);return}setDiscoveryTrail(old=>old.slice(0,-1));setDestination(previous??{kind:'home'})}
  const [selected, setSelected] = useState(0)
  const [query, setQuery] = useState('')
  const [text, setText] = useState('')
  const [importOpen,setImportOpen]=useState(false)
  const [newName, setNewName] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const size = deckSize(deck)
  const errors = validateDeck(deck)
  const analysis = (tab==='visual'||tab==='overview'||tab==='reliability'||tab==='quality'||tab==='optimization'||tab==='assignments') && !errors.length && size >= hand && size <= 60 ? analyzeDeck(deck, hand) : null
  const baseline = build.baseline
  const baselineAnalysis = tab === 'overview' && baseline && !validateDeck(baseline).length && deckSize(baseline) >= hand && deckSize(baseline) <= 60 ? analyzeDeck(baseline, hand) : null
  const incomplete = deck.cards.filter(c => c.quantity > 0 && missingAssignments(c).length > 0).length
  const card = deck.cards[selected]
  function update(index: number, patch: Partial<CardAssignment>) {
    if(patch.quantity!==undefined&&deck.cards[index]&&size-deck.cards[index].quantity+patch.quantity>60&&patch.quantity>deck.cards[index].quantity){setError('Main Deck cannot exceed 60 cards.');return}
    setError('')
    setDeck(d => {
      const current=d.cards[index];if(!current)return d
      const next={...current,...patch}
      if(next.firstCopyUtility!==null&&next.additionalCopyUtility!==null&&next.additionalCopyUtility>next.firstCopyUtility)next.additionalCopyUtility=next.firstCopyUtility
      if(next.minCopies>next.maxCopies){if(patch.minCopies!==undefined)next.maxCopies=next.minCopies;else next.minCopies=next.maxCopies}
      if(patch.quantity!==undefined&&deckSize(d)-current.quantity+next.quantity>60&&next.quantity>current.quantity){return d}
      return {...d,cards:d.cards.map((c,i)=>i===index?next:c)}
    })
  }
  function replace(next: Deck, notice: string) {
    commit(!deck.cards.length && !build.original && !build.baseline && !build.project && !errors.length ? updateActive(workspace, { deck: next, original: structuredClone(next), baseline: structuredClone(next) }) : addBuild(workspace, next, next, next)); resetView(); setMessage(notice)
  }
  function resetView() { setSelected(0); setQuery(''); setError(''); setMessage(''); setImportOpen(false); setTab('visual') }
  function validWorkspaceAction() {
    if (!errors.length) return true
    setError('Resolve current validation errors before changing builds or taking snapshots.'); return false
  }
  function changeBuild(next: Workspace) { commit(next); resetView() }
  async function restoreBackup(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; e.target.value = ''
    if (!file) return
    try {
      const next = importWorkspace(await file.text())
      if (!window.confirm('Replace ALL local builds with this backup? Export the current workspace first if needed.')) return
      setHistories({}); setPracticalSettings({}); commit(next, true); resetView(); setMessage('Workspace restored from backup.')
    } catch (err) { setError(err instanceof Error ? err.message : String(err)) }
  }
  function backup() {
    try { download('decklab-workspace.json', exportWorkspace(workspace)); setMessage('Workspace backup export requested.'); setError('') }
    catch (err) { setError(err instanceof Error ? err.message : String(err)) }
  }
  function importText(contents: string, name?: string) {
    try {
      const result = importAnyDeck(contents, name, library.cards)
      if (!validWorkspaceAction()) return
      replace(result.deck, [`Imported ${result.format}.`, ...result.warnings].join(' ')); setText('')
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }
  async function importFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; e.target.value = ''
    if (!file) return
    try { importText(await file.text(), file.name.replace(/\.[^.]+$/, '')) }
    catch (err) { setError(String(err)) }
  }
  function save(annotated: boolean) {
    try {
      const filename = (deck.name.replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '') || 'deck')
      download(`${filename}${annotated ? '-annotated' : ''}.txt`, annotated ? exportAnnotatedDeck(deck) : exportPlainDeck(deck)); setError(''); setMessage('Export requested.')
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }
  function addCard() {
    const name = newName.trim()
    if (!name) return
    if (size >= 60) {setError('Main Deck already has 60 cards.');return}
    if (deck.cards.some(c => c.name.trim().toLowerCase() === name.toLowerCase())) { setError('A card with that name already exists. Edit its quantity instead.'); return }
    setDeck(d => ({ ...d, cards: [...d.cards, createCard(name)] })); setSelected(deck.cards.length); setNewName(''); setQuery(''); setError('')
  }
  function removeCard() {
    if (!card || !window.confirm(`Remove ${card.name} and its metadata?`)) return
    setDeck(d => ({ ...d, cards: d.cards.filter((_, i) => i !== selected) })); setSelected(Math.max(0, Math.min(selected, deck.cards.length - 2)))
  }
  function toggleRole(role: CardRole) {
    if (!card) return
    const roles = card.roles ?? []
    update(selected, { roles: roles.includes(role) ? roles.filter(r => r !== role) : [...roles, role] })
  }
  return <div className={`shell ${dark ? 'dark' : 'light'} frontend-next ${tab==='visual'?'builder-mode':''}`}>
    <aside className="sidebar"><button className="brand frontend-brand" onClick={()=>navigate({kind:'home'})}>Deck<span>Lab</span></button>
      <nav className="primary-nav" aria-label="Main navigation"><button className={tab==='discover'&&destination.kind!=='top'?'active':''} onClick={()=>navigate({kind:'home'})}>Discover</button><button className={tab==='discover'&&destination.kind==='top'?'active':''} onClick={()=>navigate({kind:'top'})}>Top decks</button><button className={tab==='visual'||tab==='assignments'?'active':''} onClick={()=>setTab('visual')}>My decks</button><button className={['overview','reliability','quality'].includes(tab)?'active':''} onClick={()=>setTab('overview')}>Analysis</button><details className="frontend-more"><summary>More ▾</summary><div><button onClick={e=>{e.currentTarget.closest('details')?.removeAttribute('open');setTab('journal')}}>Journal</button><button onClick={e=>{e.currentTarget.closest('details')?.removeAttribute('open');setTab('optimization')}}>Optimizer</button></div></details></nav>
      <GlobalSearch artEnabled={library.artEnabled} artBusy={library.artBusy} onArtwork={library.loadArtwork} art={library.art} cards={library.cards} references={references} onNavigate={navigate}/><button className="theme-toggle" onClick={()=>setDark(!dark)} aria-label={dark?'Switch to light theme':'Switch to dark theme'}>{dark?'☀':'☾'}</button>
    </aside>
    <main>
      {tab!=='discover'&&<div className="deck-command panel"><label>Active deck<select value={workspace.activeId} onChange={e => { if (validWorkspaceAction()) changeBuild(selectBuild(workspace, Number(e.target.value))) }}>{workspace.builds.map(b => <option key={b.id} value={b.id}>{b.deck.name || '(Unnamed)'}{workspace.builds.filter(other => other.deck.name === b.deck.name).length > 1 ? ` (${workspace.builds.filter(other => other.deck.name === b.deck.name).findIndex(other => other.id === b.id)+1})` : ''}</option>)}</select></label><button className="deck-rename-shortcut" onClick={()=>{const name=window.prompt('Deck name',deck.name);if(name?.trim()&&name.trim()!==deck.name)setDeck(d=>({...d,name:name.trim()}))}}>Rename</button><span className="deck-count">{size} main · {deck.extraDeck?.reduce((n,c)=>n+c.quantity,0)??0} extra</span><div className="deck-command-actions"><button onClick={()=>{setTab('visual');setImportOpen(tab==='visual'?!importOpen:true);setError('')}} aria-expanded={importOpen}>Import</button><details className="deck-menu"><summary>Manage deck ▾</summary><div className="deck-menu-body"><label>Deck name<input value={deck.name} onChange={e => setDeck(d => ({ ...d, name: e.target.value }))}/></label><div className="actions wrap"><button onClick={() => { if (validWorkspaceAction()) changeBuild(addBuild(workspace,createDeck())) }}>New build</button><button onClick={() => { if (validWorkspaceAction()) changeBuild(duplicateActive(workspace)) }}>Duplicate</button><button className="danger" disabled={workspace.builds.length === 1 && deck.cards.length === 0 && !deck.extraDeck?.length && deck.name === 'Untitled deck' && !build.original && !build.baseline && !deck.groupConstraints.length && !build.project} onClick={() => { if (window.confirm(`Delete ${deck.name} and its journal? This cannot be undone without a backup.`)) {setHistories(old=>Object.fromEntries(Object.entries(old).filter(([id])=>Number(id)!==build.id)));changeBuild(deleteActive(workspace))} }}>Delete</button></div><div className="actions wrap"><button onClick={() => save(false)}>Export list</button><button onClick={() => save(true)}>Export annotated</button></div><div className="actions wrap"><button onClick={() => { if (validWorkspaceAction() && (!baseline || window.confirm('Replace the existing baseline?'))) { commit(captureBaseline(workspace)); setMessage('Baseline captured.') } }}>{baseline ? 'Replace baseline' : 'Capture baseline'}</button><button disabled={!build.original} onClick={() => { if (window.confirm('Restore original imported deck? Current edits in this build will be replaced.')) {setDeck(()=>activeBuild(restoreOriginal(latestWorkspace.current)).deck);resetView()} }}>Restore original import</button><button onClick={backup}>Export workspace</button><label className="file-button">Restore workspace<input type="file" accept=".json,.txt,application/json,text/plain" onChange={restoreBackup}/></label></div></div></details></div><div className="hand-control"><span className="muted">Hand size</span><div className="segmented">{([5,6] as const).map(h => <button key={h} className={hand === h ? 'active' : ''} onClick={() => setHand(h)}>{h===5?'5 · opening':'6 · going second'}</button>)}</div></div></div>}
      {['reliability','quality'].includes(tab)&&<nav className="section-nav analysis-main-nav" aria-label="Analysis navigation"><button onClick={()=>setTab('overview')}>← Analysis workspace</button><button className={tab==='reliability'?'active':''} onClick={()=>setTab('reliability')}>{tabNames.reliability}</button><button className={tab==='quality'?'active':''} onClick={()=>setTab('quality')}>{tabNames.quality}</button></nav>}
      {tab==='assignments'&&<nav className="section-nav"><button onClick={()=>setTab('visual')}>← Back to deck</button><button className="active">Card assignments {incomplete>0?`(${incomplete} incomplete)`:''}</button></nav>}
      {tab!=='overview'&&tab!=='discover'&&tab!=='visual'&&tab!=='optimization'&&tab!=='research'&&tab!=='journal'&&<header className="topbar compact-title"><div><h1>{tabNames[tab]}</h1><p className="page-description">{tabGuide[tab]}</p></div></header>}
      <div className={`session-note ${saved ? 'quiet-save' : 'save-warning'}`} role="status">{storageStatus} {saved ? 'Export a workspace backup for recovery or transfer.' : 'Do not refresh until your changes are saved or exported.'} {blocked && <button onClick={() => { if (window.confirm('Overwrite the existing local workspace with the current one?')) commit(workspace,true) }}>Enable saving / overwrite local data</button>}{!blocked && !saved && <button onClick={() => commit(workspace)}>Retry save</button>}</div>
      {message && <div className="notice" role="status">{message}<button onClick={() => setMessage('')} aria-label="Dismiss message">×</button></div>}
      {(error || errors.length > 0) && <div className="notice error" role="alert"><div>{error && <p>{error}</p>}{errors.map((err,i) => <p key={i}>{err}</p>)}</div>{error && <button onClick={() => setError('')} aria-label="Dismiss error">×</button>}</div>}
      {tab!=='discover'&&tab!=='research'&&tab!=='journal'&&(size < 40 || size > 60) && <div className="notice warn">Draft size: standard main decks contain 40–60 cards. {size > 60 ? 'Analysis is unavailable above 60.' : size < hand ? 'Add enough cards for the selected hand size.' : 'Small-deck analysis remains available.'}</div>}
      {tab==='visual'&&importOpen&&<section className="panel import-panel"><div className="section-head"><h2>Import a deck</h2><button onClick={()=>{setImportOpen(false);setError('')}}>Close</button></div><div className="import-body"><p className="muted">{deck.cards.length||deck.extraDeck?.length?'Imports create a separate editable build. Your current deck is preserved.':'Import into your empty build.'}</p><label>Paste card names and quantities, YDK, YDKE or annotated JSON<textarea rows={5} value={text} onChange={e=>setText(e.target.value)} placeholder={'2 Droll & Lock Bird\n3 Mulcharmy Fuwalos'}/></label><div className="actions wrap"><button className="primary" disabled={!text.trim()} onClick={()=>importText(text)}>Import text</button><label className="file-button">Open deck file<input type="file" accept=".txt,.json,.ydk,text/plain,application/json" onChange={importFile}/></label><details className="import-demo"><summary>Try an example</summary><button onClick={()=>{if(validWorkspaceAction())replace(createDemoDeck(),'Loaded fictional reference deck.')}}>Load fictional demo deck</button></details></div><p className="muted">Names and known shorthand are matched to the catalog. Fusion, Synchro, Xyz and Link monsters go to the Extra Deck automatically. Unknown or ambiguous names stop the import.</p></div></section>}
      {tab === 'discover' ? <Discovery onImportArtwork={library.importArtwork} onImportSnapshot={feed.importSnapshot} destination={destination} onBack={backDiscovery} cards={library.cards} art={library.art} status={library.status} feedStatus={feed.status} fetchedAt={feed.fetchedAt} references={references} deck={deck} hand={hand} onNavigate={navigate} onResearch={()=>setTab('research')} artEnabled={library.artEnabled} artStatus={library.artStatus} artBusy={library.artBusy} onArtwork={library.loadArtwork} onArtToggle={()=>library.setArtEnabled(!library.artEnabled)} onAdd={(name,zone)=>{if(!validWorkspaceAction())throw Error('Resolve current deck errors first.');setDeck(d=>transferCopy(d,name,zone))}} onOpen={(next,analyze)=>{if(validWorkspaceAction()){const scope=references.find(r=>r.deck.name===next.name)?.archetype??'';const tagged=recognizeStaples(scope?applyRoles(window.localStorage,scope,next):next);changeBuild(addBuild(workspace,tagged,next,next));setTab(analyze?'overview':'visual')}}}/> : tab === 'research' ? <Research key={build.id} deck={deck} hand={hand} references={workspace.research??[]} pinned={project.references} onReferences={incoming=>{const current=latestWorkspace.current;commit({...current,research:mergeReferences(current.research??[],incoming)})}} onPin={id=>commit(updateActive(workspace,{project:{...project,references:project.references.includes(id)?project.references.filter(r=>r!==id):[...project.references,id]}}))} onDeck={next=>{if(!validWorkspaceAction())throw new Error('Resolve current deck errors first.');setDeck(()=>next)}} onOpen={next=>{if(validWorkspaceAction()){changeBuild(addBuild(workspace,next,next,next));setMessage('Reference opened as a separate editable build.')}}} onDelete={id=>commit({...workspace,research:(workspace.research??[]).filter(r=>r.id!==id),builds:workspace.builds.map(b=>b.project?{...b,project:{...b.project,references:b.project.references.filter(r=>r!==id)}}:b)})}/> : tab === 'journal' ? <Journal key={build.id} deck={deck} project={project} references={workspace.research??[]} onChange={next=>commit(updateActive(workspace,{project:next}))} onRestore={(next,p)=>commit(updateActive(workspace,{deck:next,project:p}))} onResearch={()=>setTab('research')}/> : tab === 'visual' ? <VisualBuilder key={build.id} scope={inferredArchetype(deck,baseline,references)} catalog={library.cards} artSet={library.art} catalogStatus={library.status} artEnabled={library.artEnabled} artBusy={library.artBusy} artNotice={library.artStatus} downloadArtwork={library.loadArtwork} onArtToggle={()=>library.setArtEnabled(!library.artEnabled)} deck={deck} baseline={baseline} builds={workspace.builds.filter(b=>b.id!==build.id)} hand={hand} packages={workspace.packages??[]} onPackages={packages=>commit({...workspace,packages})} history={history} onUndo={()=>moveHistory('undo')} onRedo={()=>moveHistory('redo')} onImportYdk={next=>{if(!validWorkspaceAction())throw new Error('Resolve current validation errors first.');commit(addBuild(workspace,next,next,next));resetView();setTab('visual');setMessage('YDK imported into a new build.')}} onChange={next=>setDeck(()=>next)} onAssign={i=>{setSelected(i);setQuery('');setTab('assignments')}} analysis={analysis} incomplete={incomplete} onAssignments={()=>setTab('assignments')} onAnalyze={()=>setTab('overview')} onOptimize={()=>setTab('optimization')} onResearchCard={name=>navigate({kind:'card',name})}/> : tab === 'assignments' ? <>
        <div className="assignment-grid"><section className="panel list-panel"><div className="section-head"><h2>Deck list <small>{deck.cards.length}</small></h2><input aria-label="Filter cards" placeholder="Filter names…" value={query} onChange={e => setQuery(e.target.value)}/></div><div className="table-scroll"><table><thead><tr><th>Card name</th><th>Qty</th><th>Chance to draw</th><th>Metadata</th></tr></thead><tbody>{deck.cards.map((c,i) => ({c,i})).filter(({c}) => c.name.toLowerCase().includes(query.toLowerCase())).map(({c,i}) => <tr key={i} className={i === selected ? 'selected' : ''}><td><button className="card-name" onClick={() => setSelected(i)}>{c.name || '(Unnamed)'}</button></td><td><NumberSelect label={`Quantity of ${c.name}`} value={c.quantity} options={counts} onChange={v => update(i, { quantity: v ?? 0 })}/></td><td>{fmt(analysis?.cards[i]?.drawProbability, true)}</td><td><span className={`tag ${missingAssignments(c).length ? 'pending' : 'complete'}`}>{missingAssignments(c).length ? 'Incomplete' : 'Assigned'}</span></td></tr>)}</tbody></table>{!deck.cards.length && <p className="empty">Import a deck, load the demo, or add your first card.</p>}</div><form className="add-row" onSubmit={e => { e.preventDefault(); addCard() }}><input aria-label="New card name" placeholder="New card name" value={newName} onChange={e => setNewName(e.target.value)}/><button type="submit" disabled={!newName.trim()}>Add card</button></form></section>
        <section className="panel editor"><div className="section-head"><h2>{card ? card.name || 'Unnamed card' : 'Card properties'}</h2>{card && <button className="danger" onClick={removeCard}>Remove</button>}</div>{card ? <div className="editor-body"><GuideText>These properties affect the calculations. Unassigned is unknown, not zero.</GuideText><label>Card name<input value={card.name} onChange={e => update(selected, { name: e.target.value })}/></label><label>Engine package <small>Optional name shared by related cards.</small><input value={card.engineGroup ?? ''} placeholder="Optional" onChange={e => update(selected, { engineGroup: e.target.value || null })}/></label>
          <fieldset><legend>What does this card do? {card.roles === null ? '· Unassigned' : ''}</legend><GuideText>Independent starters work without another specific drawn card; conditional starters need help. Multiple roles are allowed.</GuideText><div className="roles">{ROLES.map(role => <label key={role}><input type="checkbox" checked={card.roles?.includes(role) ?? false} onChange={() => toggleRole(role)}/>{human(role)}</label>)}</div><div className="actions wrap"><button onClick={() => update(selected, { roles: [] })}>No roles</button><button onClick={() => update(selected, { roles: null })}>Mark unknown</button></div></fieldset>
          <div className="field-grid"><label>Count value toward <small>Choose one category to avoid double counting.</small><select value={card.utilityCategory ?? ''} onChange={e => update(selected, { utilityCategory: (e.target.value || null) as CardAssignment['utilityCategory'] })}><option value="">Unassigned</option><option value="engine">Engine</option><option value="non-engine">Non-engine</option></select></label><label>When can it be used? <small>Turn zero = opponent’s first turn when going second.</small><select value={card.activationTiming ?? ''} onChange={e => update(selected, { activationTiming: (e.target.value || null) as CardAssignment['activationTiming'] })}><option value="">Unassigned</option><option value="turn-zero">Turn zero</option><option value="own-turn">Own turn</option><option value="both">Both</option></select></label>
          {([['firstCopyUtility','First copy value','0–5 points for the first drawn copy.'],['additionalCopyUtility','Extra copy value','Points for each additional drawn copy.'],['brickSeverity','Brick severity','0 = no burden, 5 = severe burden.'],['requiredInDeck','Copies needed in deck','Minimum copies that must remain after drawing.']] as const).map(([key,label,help]) => <label key={key}>{label}<small>{help}</small><NumberSelect label={label} value={card[key]} options={key === 'requiredInDeck' ? counts : weights} unknown onChange={v => update(selected, { [key]: v })}/></label>)}</div>
          <Disclosure title="Advanced card settings" subtitle="Optimizer limits, review status and reasoning"><div className="field-grid"><label>Min copies<NumberSelect label="Minimum copies" value={card.minCopies} options={counts} onChange={v => update(selected, { minCopies: v ?? 0 })}/></label><label>Max copies<NumberSelect label="Maximum copies" value={card.maxCopies} options={counts} onChange={v => update(selected, { maxCopies: v ?? 3 })}/></label></div><label>Review status<select value={card.reviewStatus} onChange={e => update(selected, { reviewStatus: e.target.value as CardAssignment['reviewStatus'] })}>{['unreviewed','provisional','reviewed'].map(s => <option key={s} value={s}>{human(s)}</option>)}</select></label><label>Assignment reasoning<textarea rows={3} value={card.reasoning} onChange={e => update(selected, { reasoning: e.target.value })}/></label></Disclosure>{missingAssignments(card).length > 0 && <p className="muted">Unassigned: {missingAssignments(card).join(', ')}</p>}</div> : <p className="empty">Select a card to edit its metadata.</p>}</section></div>
      </> : tab === 'optimization' ? (analysis ? <Optimization key={`${build.id}:${hand}:${JSON.stringify({...deck,groupConstraints:[]})}`} deck={deck} hand={hand} onGroups={groups=>setDeck(d=>({...d,groupConstraints:groups}))} onSave={next=>{commit(addBuild(workspace,next,null,deck));resetView();setMessage('Proposed build saved with the source as its baseline.')}}/> : <section className="panel empty">Import a valid deck before optimizing.</section>) : tab === 'reliability' || tab === 'quality' ? (analysis ? <Analytics deck={deck} hand={hand} mode={tab}/> : <section className="panel empty">Import a valid deck with enough cards for the selected hand size.</section>) : <>{analysis ? <><PracticalAnalysis onChange={next=>setDeck(()=>next)} history={history} onUndo={()=>moveHistory('undo')} onRedo={()=>moveHistory('redo')} key={build.id} deck={deck} baseline={baseline} hand={hand} cards={library.cards} art={library.art} references={references} settings={practicalSettings[build.id]??defaultPracticalSettings()} onSettings={patch=>setPracticalSettings(old=>({...old,[build.id]:{...(old[build.id]??defaultPracticalSettings()),...patch}}))} onBuild={()=>setTab('visual')} onCard={name=>navigate({kind:'card',name})} onArchetype={name=>navigate({kind:'archetype',name})} details={<section className="pa-legacy"><div className="overview-heading"><h2>At a glance</h2><span className="muted">{hand} cards drawn · probabilities and weighted estimates</span></div><div className="stats-grid primary-stats"><Stat title="Open an independent starter" metric={analysis.independentStarterAccess} percentage description="Chance of at least one independent starter; not a guarantee of a playable combo."/><Stat title="Keep required cards in deck" metric={analysis.combinedGarnetAvailability} percentage description="Chance all declared garnet requirements remain satisfied."/><Stat title="Open a hand trap" metric={analysis.handTrapAccess} percentage description="At least one tagged hand trap in the selected hand. Six cards include your draw for turn."/></div><div className="overview-links"><button onClick={()=>setTab('reliability')}>Explore consistency →</button><button onClick={()=>setTab('quality')}>Explore hand quality →</button><button onClick={()=>setTab('optimization')}>Compare or optimize ratios →</button></div><Disclosure title="More hand statistics" subtitle="Weighted value, board breakers and brick burden"><GuideText>Utility scores are expected points per hand, based on your 0–5 card assignments. They are not percentages or predictions of win rate.</GuideText><div className="stats-grid"><Stat title="Open a board breaker" metric={analysis.boardBreakerAccess} percentage description="At least one tagged board breaker in selected hand."/><Stat title="Engine hand value" metric={analysis.engineUtility} description="Average engine points per hand after duplicate penalties."/><Stat title="Non-engine hand value" metric={analysis.nonEngineUtility} description="Average non-engine points per hand after duplicate penalties."/><Stat title="Disruption before your first turn" metric={analysis.turnZeroNonEngineUtility} description="Average turn-zero non-engine points from the first five cards only."/><Stat title="Brick burden" metric={analysis.expectedBrickBurden} description="Average sum of brick severity points. Lower is better."/><Stat title="Weighted slot efficiency" metric={analysis.slotUtilityEfficiency} percentage description="Expected total utility divided by five points per card."/></div></Disclosure><section className="panel baseline-panel"><div className="section-head"><h2>Baseline comparison</h2><div className="actions wrap"><span className="muted">{baseline?.name ?? 'No baseline captured'}</span><button onClick={()=>{if(validWorkspaceAction()&&(!baseline||window.confirm('Replace the existing baseline?'))){commit(captureBaseline(workspace));setMessage('Baseline captured.')}}}>{baseline?'Replace baseline':'Capture baseline'}</button></div></div>{baselineAnalysis ? <div className="table-scroll"><table><thead><tr><th>Metric</th><th>Baseline</th><th>Current</th><th>Change</th></tr></thead><tbody>{([
          ['Open an independent starter','independentStarterAccess',true],['Open a hand trap','handTrapAccess',true],['Open a board breaker','boardBreakerAccess',true],['Keep required cards in deck','combinedGarnetAvailability',true],['Engine hand value','engineUtility',false],['Non-engine hand value','nonEngineUtility',false],['Disruption before your first turn','turnZeroNonEngineUtility',false],['Brick burden','expectedBrickBurden',false],['Weighted slot efficiency','slotUtilityEfficiency',true]
        ] as const).map(([label,key,percent]) => { const a = baselineAnalysis[key].value; const b = analysis[key].value; const delta = a === null || b === null ? null : b-a; return <tr key={key}><td>{label}</td><td>{fmt(a,percent)}</td><td>{fmt(b,percent)}</td><td>{delta === null ? '—' : `${delta > 0 ? '+' : ''}${(delta*(percent?100:1)).toFixed(percent?2:3)}${percent?' pp':''}`}</td></tr> })}</tbody></table></div> : <p className="empty">{baseline ? 'Baseline cannot be analyzed at this hand size.' : 'Capture the current deck as a frozen reference, then change cards to see how the statistics move.'}</p>}</section><Disclosure title="Individual card contributions" subtitle="See how each card affects the calculated statistics"><div className="table-scroll"><table><thead><tr><th>Card name</th><th>Copies</th><th>Access probability</th><th>Utility</th><th>Brick burden</th><th>Garnet availability</th></tr></thead><tbody>{analysis.cards.map((c,i) => <tr key={i}><td>{c.name}</td><td>{c.quantity}</td><td><div className="prob"><span>{fmt(c.drawProbability,true)}</span><div className="track"><div style={{ width: `${100*c.drawProbability}%` }}/></div></div></td><td>{fmt(c.utility)}</td><td>{fmt(c.brickBurden)}</td><td>{fmt(c.garnetAvailability,true)}</td></tr>)}</tbody></table></div></Disclosure><p className="session-note">Probabilities use exact combinatorial counts; weights are subjective assignments. Access does not establish playability or interruption resistance. A dash indicates an unavailable or unassigned metric.</p></section>}/></> : <section className="panel empty"><h2>{size===0?'Start with a deck':'Analysis unavailable'}</h2><p>{size===0?'Import a deck, browse competitive builds or add cards to begin.':`Resolve validation errors and use a deck of at least ${hand} and at most 60 cards.`}</p><div className="actions wrap"><button className="primary" onClick={()=>setTab('visual')}>Open deck builder</button><button onClick={()=>{setTab('visual');setImportOpen(true)}}>Import a deck</button><button onClick={()=>navigate({kind:'top'})}>Browse competitive decks</button></div></section>}</>}
    </main>
  </div>
}
export default App
