import { useState } from 'react'
import type { ChangeEvent } from 'react'
import { analyzeDeck } from './math/analysis'
import type { Metric } from './math/analysis'
import { createCard, createDeck, deckSize, missingAssignments, ROLES, validateDeck } from './model/deck'
import type { CardAssignment, CardRole, Deck } from './model/deck'
import { importDeckText, exportAnnotatedDeck, exportPlainDeck } from './io/deckFiles'
import { createDemoDeck } from './workspace/demo'
import { activeBuild, addBuild, captureBaseline, createWorkspace, deleteActive, duplicateActive, exportWorkspace, importWorkspace, loadWorkspace, restoreOriginal, saveWorkspace, selectBuild, updateActive } from './workspace/workspace'
import type { Workspace } from './workspace/workspace'
import { Analytics } from './workspace/Analytics'
import { Optimization } from './workspace/Optimization'
import { Disclosure, GuideText } from './workspace/Guide'
import { VisualBuilder } from './library/VisualBuilder'
import './App.css'

type Tab = 'visual' | 'overview' | 'assignments' | 'reliability' | 'quality' | 'optimization'
const tabNames: Record<Tab,string> = {visual:'Deck builder',assignments:'Card assignments',overview:'Overview',reliability:'Consistency',quality:'Hand quality',optimization:'Optimizer'}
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
  visual:'Build your deck directly from the card library. The same saved deck powers all analytical tools.',
  assignments:'Import a list, then tell DeckLab what each card does. The analysis uses these assignments, not card text.',
  overview:'Check the main probabilities and compare changes against your baseline.',
  reliability:'Find out how often you open starters, draw bricks or lose required deck targets.',
  quality:'See what your opening hand contains and define what a good hand means to you.',
  optimization:'Compare ratios or search for a better build while preserving the statistics that matter.'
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
  const [blocked, setBlocked] = useState(Boolean(initial.problem))
  const [storageStatus, setStorageStatus] = useState(initial.problem ?? 'Local saving ready.')
  const [saved, setSaved] = useState(!initial.problem)
  const build = activeBuild(workspace)
  const deck = build.deck
  const hand = workspace.hand
  const dark = workspace.dark
  function commit(next: Workspace, override = false) {
    setWorkspace(next)
    if (blocked && !override) { setSaved(false); return }
    try {
      saveWorkspace(window.localStorage, next)
      setBlocked(false); setSaved(true); setStorageStatus('Saved locally on this browser.')
    } catch (e) {
      setSaved(false); setStorageStatus(`Not saved: ${String(e)}. The last valid local save is unchanged.`)
    }
  }
  function setDeck(update: (previous: Deck) => Deck) { commit(updateActive(workspace, { deck: update(deck) })) }
  function setHand(h: 5 | 6) { commit({ ...workspace, hand: h }) }
  function setDark(value: boolean) { commit({ ...workspace, dark: value }) }
  const [tab, setTab] = useState<Tab>('visual')
  const [selected, setSelected] = useState(0)
  const [query, setQuery] = useState('')
  const [text, setText] = useState('')
  const [importOpen,setImportOpen]=useState(false)
  const [newName, setNewName] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const size = deckSize(deck)
  const errors = validateDeck(deck)
  const analysis = errors.length || size < hand || size > 60 ? null : analyzeDeck(deck, hand)
  const baseline = build.baseline
  const baselineAnalysis = baseline && deckSize(baseline) >= hand && deckSize(baseline) <= 60 ? analyzeDeck(baseline, hand) : null
  const incomplete = deck.cards.filter(c => c.quantity > 0 && missingAssignments(c).length > 0).length
  const card = deck.cards[selected]
  function update(index: number, patch: Partial<CardAssignment>) {
    setDeck(d => ({ ...d, cards: d.cards.map((c, i) => i === index ? { ...c, ...patch } : c) }))
  }
  function replace(next: Deck, notice: string) {
    commit(!deck.cards.length && !build.original && !build.baseline && !errors.length ? updateActive(workspace, { deck: next, original: structuredClone(next) }) : addBuild(workspace, next, next)); resetView(); setMessage(notice)
  }
  function resetView() { setSelected(0); setQuery(''); setError(''); setImportOpen(false); setTab('visual') }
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
      commit(next, true); resetView(); setMessage('Workspace restored from backup.')
    } catch (err) { setError(err instanceof Error ? err.message : String(err)) }
  }
  function backup() {
    try { download('decklab-workspace.json', exportWorkspace(workspace)); setMessage('Workspace backup export requested.'); setError('') }
    catch (err) { setError(err instanceof Error ? err.message : String(err)) }
  }
  function importText(contents: string, name?: string) {
    try {
      const result = importDeckText(contents, name)
      if (!validWorkspaceAction()) return
      replace(result.deck, [`Imported ${result.format}.`, ...result.warnings].join(' '))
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
  return <div className={`shell ${dark ? 'dark' : 'light'} ${tab==='visual'?'builder-mode':''}`}>
    <aside className="sidebar"><div className="brand"><span className="brand-mark">D</span><div>DeckLab<small>DECKBUILDING LAB</small></div></div>
      <div className="nav-label">WORKSPACE</div>
      <nav><button className={tab === 'visual' ? 'active' : ''} onClick={() => setTab('visual')}>Deck builder</button><button className={tab === 'assignments' ? 'active' : ''} onClick={() => setTab('assignments')}>Card assignments</button><button className={tab === 'overview' ? 'active' : ''} onClick={() => setTab('overview')}>Overview</button></nav>
      <div className="nav-label">ANALYSIS</div><nav><button className={tab === 'reliability' ? 'active' : ''} onClick={() => setTab('reliability')}>Consistency</button><button className={tab === 'quality' ? 'active' : ''} onClick={() => setTab('quality')}>Hand quality</button></nav><div className="nav-label">OPTIMIZE</div><nav><button className={tab === 'optimization' ? 'active' : ''} onClick={() => setTab('optimization')}>Optimizer</button></nav>
      <div className="side-bottom"><span className="status-dot"/> {saved ? 'Local workspace' : 'Unsaved changes'} <small>DeckLab · v0.15</small><button className="quiet" onClick={() => setDark(!dark)}>{dark ? 'Light theme' : 'Dark theme'}</button></div>
    </aside>
    <main>
      <header className="topbar"><div><span className="eyebrow">CURRENT WORKSPACE</span><h1>{tabNames[tab]}</h1><p className="page-description">{tabGuide[tab]}</p></div><div className="actions"><button onClick={() => save(false)}>Export list</button><button className="primary" onClick={() => save(true)}>Export annotated</button></div></header>
      <div className="workspace-header"><section className="panel workspace-controls"><div className="workspace-main"><label>Saved builds<select value={workspace.activeId} onChange={e => { if (validWorkspaceAction()) changeBuild(selectBuild(workspace, Number(e.target.value))) }}>{workspace.builds.map(b => <option key={b.id} value={b.id}>{b.deck.name || '(Unnamed)'}{workspace.builds.filter(other => other.deck.name === b.deck.name).length > 1 ? ` (${workspace.builds.filter(other => other.deck.name === b.deck.name).findIndex(other => other.id === b.id)+1})` : ''}</option>)}</select></label><div className="actions wrap"><button onClick={() => { if (validWorkspaceAction()) changeBuild(addBuild(workspace,createDeck())) }}>New build</button><button onClick={() => { if (validWorkspaceAction()) changeBuild(duplicateActive(workspace)) }}>Duplicate</button><button className="danger" disabled={workspace.builds.length === 1 && deck.cards.length === 0 && !deck.extraDeck?.length && deck.name === 'Untitled deck' && !build.original && !build.baseline && !deck.groupConstraints.length} onClick={() => { if (window.confirm(`Delete ${deck.name}? This cannot be undone without a backup.`)) changeBuild(deleteActive(workspace)) }}>Delete</button></div></div><details className="workspace-tools"><summary>Snapshots & backups</summary><div className="actions wrap"><button onClick={() => { if (validWorkspaceAction() && (!baseline || window.confirm('Replace the existing baseline?'))) { commit(captureBaseline(workspace)); setMessage('Baseline captured.') } }}>{baseline ? 'Replace baseline' : 'Capture baseline'}</button><button disabled={!build.original} onClick={() => { if (window.confirm('Restore original imported deck? Current edits in this build will be replaced.')) changeBuild(restoreOriginal(workspace)) }}>Restore original import</button><button onClick={backup}>Export workspace</button><label className="file-button">Restore workspace<input type="file" accept=".json,.txt,application/json,text/plain" onChange={restoreBackup}/></label></div></details></section>
      <div className="deckbar"><label>Deck name<input value={deck.name} onChange={e => setDeck(d => ({ ...d, name: e.target.value }))}/></label><div><span className="eyebrow">MAIN DECK</span><b>{size} <small>/ 40–60</small></b></div><div><span className="eyebrow">CARD NAMES</span><b>{deck.cards.filter(c => c.quantity > 0).length}</b></div><div><span className="eyebrow">INCOMPLETE</span><b>{incomplete}</b></div><div><span className="eyebrow">CARDS DRAWN</span><div className="segmented">{([5,6] as const).map(h => <button key={h} className={hand === h ? 'active' : ''} onClick={() => setHand(h)}>{h===5?'5 · opening':'6 · going second'}</button>)}</div></div></div>
      </div>
      <div className={`session-note ${saved ? '' : 'save-warning'}`} role="status">{storageStatus} {saved ? 'Export a workspace backup for recovery or transfer.' : 'Do not refresh until your changes are saved or exported.'} {blocked && <button onClick={() => { if (window.confirm('Overwrite the existing local workspace with the current one?')) commit(workspace,true) }}>Enable saving / overwrite local data</button>}{!blocked && !saved && <button onClick={() => commit(workspace)}>Retry save</button>}</div>
      {message && <div className="notice" role="status">{message}<button onClick={() => setMessage('')} aria-label="Dismiss message">×</button></div>}
      {(error || errors.length > 0) && <div className="notice error" role="alert"><div>{error && <p>{error}</p>}{errors.map((err,i) => <p key={i}>{err}</p>)}</div>{error && <button onClick={() => setError('')} aria-label="Dismiss error">×</button>}</div>}
      {(size < 40 || size > 60) && <div className="notice warn">Draft size: standard main decks contain 40–60 cards. {size > 60 ? 'Analysis is unavailable above 60.' : size < hand ? 'Add enough cards for the selected hand size.' : 'Small-deck analysis remains available.'}</div>}
      {tab==='visual'&&importOpen&&<section className="panel import-panel"><div className="section-head"><h2>Import a deck</h2><button onClick={()=>setImportOpen(false)}>Close</button></div><div className="import-body"><label>Paste a quantity-based list or annotated JSON<textarea rows={5} value={text} onChange={e=>setText(e.target.value)} placeholder={'2 Droll & Lock Bird\n3 Mulcharmy Fuwalos'}/></label><div className="actions wrap"><button className="primary" disabled={!text.trim()} onClick={()=>importText(text)}>Import text</button><label className="file-button">Open TXT / JSON<input type="file" accept=".txt,.json,text/plain,application/json" onChange={importFile}/></label><button onClick={()=>{if(validWorkspaceAction())replace(createDemoDeck(),'Loaded fictional reference deck.')}}>Load synthetic demo</button></div><p className="muted">For YDK files use Packages & candidates.</p></div></section>}
      {tab === 'visual' ? <VisualBuilder key={build.id} deck={deck} baseline={baseline} builds={workspace.builds.filter(b=>b.id!==build.id)} hand={hand} packages={workspace.packages??[]} onPackages={packages=>commit({...workspace,packages})} onImportYdk={next=>{if(!validWorkspaceAction())throw new Error('Resolve current validation errors first.');commit(addBuild(workspace,next,next));resetView();setTab('visual');setMessage('YDK imported into a new build.')}} onChange={next=>setDeck(()=>next)} onAssign={i=>{setSelected(i);setQuery('');setTab('assignments')}} onImport={()=>setImportOpen(v=>!v)} analysis={analysis} incomplete={incomplete} onAssignments={()=>setTab('assignments')} onAnalyze={()=>setTab('overview')} onOptimize={()=>setTab('optimization')}/> : tab === 'assignments' ? <>
        <div className="guide-strip"><div><b>1. Import or add cards</b><span>Build your list.</span></div><div><b>2. Assign card properties</b><span>Select a card to edit it.</span></div><div><b>3. Review your deck</b><span>{incomplete ? `${incomplete} included card names need assignments.` : 'Open the overview to see results.'}</span><button onClick={()=>setTab('overview')}>Go to overview →</button></div></div>
        <details className="panel import-panel" open={deck.cards.length === 0 || undefined}><summary>Import or load a deck (new build)</summary><div className="import-body"><label>Paste a quantity-based list or annotated JSON<textarea rows={4} value={text} onChange={e => setText(e.target.value)} placeholder={'2 Droll & Lock Bird\n3 Mulcharmy Fuwalos'}/></label><div className="actions wrap"><button className="primary" disabled={!text.trim()} onClick={() => importText(text)}>Import text</button><label className="file-button">Open TXT / JSON<input type="file" accept=".txt,.json,text/plain,application/json" onChange={importFile}/></label><button onClick={() => { if (validWorkspaceAction()) replace(createDemoDeck(), 'Loaded fictional reference deck. All assignments are synthetic.') }}>Load synthetic demo</button></div></div></details>
        <div className="assignment-grid"><section className="panel list-panel"><div className="section-head"><h2>Deck list <small>{deck.cards.length}</small></h2><input aria-label="Filter cards" placeholder="Filter names…" value={query} onChange={e => setQuery(e.target.value)}/></div><div className="table-scroll"><table><thead><tr><th>Card name</th><th>Qty</th><th>Chance to draw</th><th>Metadata</th></tr></thead><tbody>{deck.cards.map((c,i) => ({c,i})).filter(({c}) => c.name.toLowerCase().includes(query.toLowerCase())).map(({c,i}) => <tr key={i} className={i === selected ? 'selected' : ''}><td><button className="card-name" onClick={() => setSelected(i)}>{c.name || '(Unnamed)'}</button></td><td><NumberSelect label={`Quantity of ${c.name}`} value={c.quantity} options={counts} onChange={v => update(i, { quantity: v ?? 0 })}/></td><td>{fmt(analysis?.cards[i]?.drawProbability, true)}</td><td><span className={`tag ${missingAssignments(c).length ? 'pending' : 'complete'}`}>{missingAssignments(c).length ? 'Incomplete' : 'Assigned'}</span></td></tr>)}</tbody></table>{!deck.cards.length && <p className="empty">Import a deck, load the demo, or add your first card.</p>}</div><form className="add-row" onSubmit={e => { e.preventDefault(); addCard() }}><input aria-label="New card name" placeholder="New card name" value={newName} onChange={e => setNewName(e.target.value)}/><button type="submit" disabled={!newName.trim()}>Add card</button></form></section>
        <section className="panel editor"><div className="section-head"><h2>{card ? card.name || 'Unnamed card' : 'Card properties'}</h2>{card && <button className="danger" onClick={removeCard}>Remove</button>}</div>{card ? <div className="editor-body"><GuideText>These properties affect the calculations. Unassigned is unknown, not zero.</GuideText><label>Card name<input value={card.name} onChange={e => update(selected, { name: e.target.value })}/></label><label>Engine package <small>Optional name shared by related cards.</small><input value={card.engineGroup ?? ''} placeholder="Optional" onChange={e => update(selected, { engineGroup: e.target.value || null })}/></label>
          <fieldset><legend>What does this card do? {card.roles === null ? '· Unassigned' : ''}</legend><GuideText>Independent starters work without another specific drawn card; conditional starters need help. Multiple roles are allowed.</GuideText><div className="roles">{ROLES.map(role => <label key={role}><input type="checkbox" checked={card.roles?.includes(role) ?? false} onChange={() => toggleRole(role)}/>{human(role)}</label>)}</div><div className="actions wrap"><button onClick={() => update(selected, { roles: [] })}>No roles</button><button onClick={() => update(selected, { roles: null })}>Mark unknown</button></div></fieldset>
          <div className="field-grid"><label>Count value toward <small>Choose one category to avoid double counting.</small><select value={card.utilityCategory ?? ''} onChange={e => update(selected, { utilityCategory: (e.target.value || null) as CardAssignment['utilityCategory'] })}><option value="">Unassigned</option><option value="engine">Engine</option><option value="non-engine">Non-engine</option></select></label><label>When can it be used? <small>Turn zero = opponent’s first turn when going second.</small><select value={card.activationTiming ?? ''} onChange={e => update(selected, { activationTiming: (e.target.value || null) as CardAssignment['activationTiming'] })}><option value="">Unassigned</option><option value="turn-zero">Turn zero</option><option value="own-turn">Own turn</option><option value="both">Both</option></select></label>
          {([['firstCopyUtility','First copy value','0–5 points for the first drawn copy.'],['additionalCopyUtility','Extra copy value','Points for each additional drawn copy.'],['brickSeverity','Brick severity','0 = no burden, 5 = severe burden.'],['requiredInDeck','Copies needed in deck','Minimum copies that must remain after drawing.']] as const).map(([key,label,help]) => <label key={key}>{label}<small>{help}</small><NumberSelect label={label} value={card[key]} options={key === 'requiredInDeck' ? counts : weights} unknown onChange={v => update(selected, { [key]: v })}/></label>)}</div>
          <Disclosure title="Advanced card settings" subtitle="Optimizer limits, review status and reasoning"><div className="field-grid"><label>Min copies<NumberSelect label="Minimum copies" value={card.minCopies} options={counts} onChange={v => update(selected, { minCopies: v ?? 0 })}/></label><label>Max copies<NumberSelect label="Maximum copies" value={card.maxCopies} options={counts} onChange={v => update(selected, { maxCopies: v ?? 3 })}/></label></div><label>Review status<select value={card.reviewStatus} onChange={e => update(selected, { reviewStatus: e.target.value as CardAssignment['reviewStatus'] })}>{['unreviewed','provisional','reviewed'].map(s => <option key={s} value={s}>{human(s)}</option>)}</select></label><label>Assignment reasoning<textarea rows={3} value={card.reasoning} onChange={e => update(selected, { reasoning: e.target.value })}/></label></Disclosure>{missingAssignments(card).length > 0 && <p className="muted">Unassigned: {missingAssignments(card).join(', ')}</p>}</div> : <p className="empty">Select a card to edit its metadata.</p>}</section></div>
      </> : tab === 'optimization' ? (analysis ? <Optimization key={`${build.id}:${hand}:${JSON.stringify({...deck,groupConstraints:[]})}`} deck={deck} hand={hand} onGroups={groups=>setDeck(d=>({...d,groupConstraints:groups}))} onSave={next=>{commit(addBuild(workspace,next,null,deck));resetView();setMessage('Proposed build saved with the source as its baseline.')}}/> : <section className="panel empty">Import a valid deck before optimizing.</section>) : tab === 'reliability' || tab === 'quality' ? (analysis ? <Analytics deck={deck} hand={hand} mode={tab}/> : <section className="panel empty">Import a valid deck with enough cards for the selected hand size.</section>) : <>{analysis ? <><div className="overview-heading"><h2>At a glance</h2><span className="muted">{hand} cards drawn · probabilities and weighted estimates</span></div><div className="stats-grid primary-stats"><Stat title="Open an independent starter" metric={analysis.independentStarterAccess} percentage description="Chance of at least one independent starter; not a guarantee of a playable combo."/><Stat title="Keep required cards in deck" metric={analysis.combinedGarnetAvailability} percentage description="Chance all declared garnet requirements remain satisfied."/><Stat title="Open a hand trap" metric={analysis.handTrapAccess} percentage description="At least one tagged hand trap in the selected hand. Six cards include your draw for turn."/></div><div className="overview-links"><button onClick={()=>setTab('reliability')}>Explore consistency →</button><button onClick={()=>setTab('quality')}>Explore hand quality →</button><button onClick={()=>setTab('optimization')}>Compare or optimize ratios →</button></div><Disclosure title="More hand statistics" subtitle="Weighted value, board breakers and brick burden"><GuideText>Utility scores are expected points per hand, based on your 0–5 card assignments. They are not percentages or predictions of win rate.</GuideText><div className="stats-grid"><Stat title="Open a board breaker" metric={analysis.boardBreakerAccess} percentage description="At least one tagged board breaker in selected hand."/><Stat title="Engine hand value" metric={analysis.engineUtility} description="Average engine points per hand after duplicate penalties."/><Stat title="Non-engine hand value" metric={analysis.nonEngineUtility} description="Average non-engine points per hand after duplicate penalties."/><Stat title="Disruption before your first turn" metric={analysis.turnZeroNonEngineUtility} description="Average turn-zero non-engine points from the first five cards only."/><Stat title="Brick burden" metric={analysis.expectedBrickBurden} description="Average sum of brick severity points. Lower is better."/><Stat title="Weighted slot efficiency" metric={analysis.slotUtilityEfficiency} percentage description="Expected total utility divided by five points per card."/></div></Disclosure><section className="panel baseline-panel"><div className="section-head"><h2>Baseline comparison</h2><div className="actions wrap"><span className="muted">{baseline?.name ?? 'No baseline captured'}</span><button onClick={()=>{if(validWorkspaceAction()&&(!baseline||window.confirm('Replace the existing baseline?'))){commit(captureBaseline(workspace));setMessage('Baseline captured.')}}}>{baseline?'Replace baseline':'Capture baseline'}</button></div></div>{baselineAnalysis ? <div className="table-scroll"><table><thead><tr><th>Metric</th><th>Baseline</th><th>Current</th><th>Change</th></tr></thead><tbody>{([
          ['Open an independent starter','independentStarterAccess',true],['Open a hand trap','handTrapAccess',true],['Open a board breaker','boardBreakerAccess',true],['Keep required cards in deck','combinedGarnetAvailability',true],['Engine hand value','engineUtility',false],['Non-engine hand value','nonEngineUtility',false],['Disruption before your first turn','turnZeroNonEngineUtility',false],['Brick burden','expectedBrickBurden',false],['Weighted slot efficiency','slotUtilityEfficiency',true]
        ] as const).map(([label,key,percent]) => { const a = baselineAnalysis[key].value; const b = analysis[key].value; const delta = a === null || b === null ? null : b-a; return <tr key={key}><td>{label}</td><td>{fmt(a,percent)}</td><td>{fmt(b,percent)}</td><td>{delta === null ? '—' : `${delta > 0 ? '+' : ''}${(delta*(percent?100:1)).toFixed(percent?2:3)}${percent?' pp':''}`}</td></tr> })}</tbody></table></div> : <p className="empty">{baseline ? 'Baseline cannot be analyzed at this hand size.' : 'Capture the current deck as a frozen reference, then change cards to see how the statistics move.'}</p>}</section><Disclosure title="Individual card contributions" subtitle="See how each card affects the calculated statistics"><div className="table-scroll"><table><thead><tr><th>Card name</th><th>Copies</th><th>Access probability</th><th>Utility</th><th>Brick burden</th><th>Garnet availability</th></tr></thead><tbody>{analysis.cards.map((c,i) => <tr key={i}><td>{c.name}</td><td>{c.quantity}</td><td><div className="prob"><span>{fmt(c.drawProbability,true)}</span><div className="track"><div style={{ width: `${100*c.drawProbability}%` }}/></div></div></td><td>{fmt(c.utility)}</td><td>{fmt(c.brickBurden)}</td><td>{fmt(c.garnetAvailability,true)}</td></tr>)}</tbody></table></div></Disclosure><p className="session-note">Probabilities use exact combinatorial counts; weights are subjective assignments. Access does not establish playability or interruption resistance. A dash indicates an unavailable or unassigned metric.</p></> : <section className="panel empty">Analysis unavailable. Resolve validation errors and use a deck of at least {hand} and at most 60 cards.</section>}</>}
    </main>
  </div>
}
export default App
