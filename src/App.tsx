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
import './App.css'

type Tab = 'overview' | 'assignments' | 'reliability' | 'quality'
const tabNames: Record<Tab,string> = {assignments:'Card assignments',overview:'Deck overview',reliability:'Engine & reliability',quality:'Hand quality'}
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
function Stat({ title, metric, percentage, description }: { title: string; metric: Metric; percentage?: boolean; description: string }) {
  return <article className="stat"><span className="eyebrow">{title}</span><strong>{fmt(metric.value, percentage)}</strong><p>{description}</p>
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
  const [tab, setTab] = useState<Tab>('assignments')
  const [selected, setSelected] = useState(0)
  const [query, setQuery] = useState('')
  const [text, setText] = useState('')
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
  function resetView() { setSelected(0); setQuery(''); setError(''); setTab('assignments') }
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
  return <div className={`shell ${dark ? 'dark' : 'light'}`}>
    <aside className="sidebar"><div className="brand"><span className="brand-mark">D</span><div>DeckLab<small>DECK ANALYTICS</small></div></div>
      <div className="nav-label">WORKSPACE</div>
      <nav><button className={tab === 'assignments' ? 'active' : ''} onClick={() => setTab('assignments')}>Card assignments</button><button className={tab === 'overview' ? 'active' : ''} onClick={() => setTab('overview')}>Overview</button></nav>
      <div className="nav-label">ANALYSIS</div><nav><button className={tab === 'reliability' ? 'active' : ''} onClick={() => setTab('reliability')}>Engine & reliability</button><button className={tab === 'quality' ? 'active' : ''} onClick={() => setTab('quality')}>Hand quality</button></nav><div className="nav-label">COMING NEXT</div><div className="planned">Optimization</div>
      <div className="side-bottom"><span className="status-dot"/> {saved ? 'Local workspace' : 'Unsaved changes'} <small>Analytics 07 · v0.3</small><button className="quiet" onClick={() => setDark(!dark)}>{dark ? 'Light theme' : 'Dark theme'}</button></div>
    </aside>
    <main>
      <header className="topbar"><div><span className="eyebrow">CURRENT WORKSPACE</span><h1>{tabNames[tab]}</h1></div><div className="actions"><button onClick={() => save(false)}>Export list</button><button className="primary" onClick={() => save(true)}>Export annotated</button></div></header>
      <section className="panel workspace-controls"><div className="workspace-main"><label>Saved builds<select value={workspace.activeId} onChange={e => { if (validWorkspaceAction()) changeBuild(selectBuild(workspace, Number(e.target.value))) }}>{workspace.builds.map(b => <option key={b.id} value={b.id}>{b.deck.name || '(Unnamed)'}{workspace.builds.filter(other => other.deck.name === b.deck.name).length > 1 ? ` (${workspace.builds.filter(other => other.deck.name === b.deck.name).findIndex(other => other.id === b.id)+1})` : ''}</option>)}</select></label><div className="actions wrap"><button onClick={() => { if (validWorkspaceAction()) changeBuild(addBuild(workspace,createDeck())) }}>New build</button><button onClick={() => { if (validWorkspaceAction()) changeBuild(duplicateActive(workspace)) }}>Duplicate</button><button className="danger" disabled={workspace.builds.length === 1 && deck.cards.length === 0 && deck.name === 'Untitled deck' && !build.original && !build.baseline && !deck.groupConstraints.length} onClick={() => { if (window.confirm(`Delete ${deck.name}? This cannot be undone without a backup.`)) changeBuild(deleteActive(workspace)) }}>Delete</button></div></div><details className="workspace-tools"><summary>Snapshots & backups</summary><div className="actions wrap"><button onClick={() => { if (validWorkspaceAction() && (!baseline || window.confirm('Replace the existing baseline?'))) { commit(captureBaseline(workspace)); setMessage('Baseline captured.') } }}>{baseline ? 'Replace baseline' : 'Capture baseline'}</button><button disabled={!build.original} onClick={() => { if (window.confirm('Restore original imported deck? Current edits in this build will be replaced.')) changeBuild(restoreOriginal(workspace)) }}>Restore original import</button><button onClick={backup}>Export workspace</button><label className="file-button">Restore workspace<input type="file" accept=".json,.txt,application/json,text/plain" onChange={restoreBackup}/></label></div></details></section>
      <div className="deckbar"><label>Deck name<input value={deck.name} onChange={e => setDeck(d => ({ ...d, name: e.target.value }))}/></label><div><span className="eyebrow">MAIN DECK</span><b>{size} <small>/ 40–60</small></b></div><div><span className="eyebrow">CARD NAMES</span><b>{deck.cards.filter(c => c.quantity > 0).length}</b></div><div><span className="eyebrow">INCOMPLETE</span><b>{incomplete}</b></div><div><span className="eyebrow">HAND SIZE</span><div className="segmented">{([5,6] as const).map(h => <button key={h} className={hand === h ? 'active' : ''} onClick={() => setHand(h)}>{h}</button>)}</div></div></div>
      <div className={`session-note ${saved ? '' : 'save-warning'}`} role="status">{storageStatus} {saved ? 'Export a workspace backup for recovery or transfer.' : 'Do not refresh until your changes are saved or exported.'} {blocked && <button onClick={() => { if (window.confirm('Overwrite the existing local workspace with the current one?')) commit(workspace,true) }}>Enable saving / overwrite local data</button>}{!blocked && !saved && <button onClick={() => commit(workspace)}>Retry save</button>}</div>
      {message && <div className="notice" role="status">{message}<button onClick={() => setMessage('')} aria-label="Dismiss message">×</button></div>}
      {(error || errors.length > 0) && <div className="notice error" role="alert"><div>{error && <p>{error}</p>}{errors.map((err,i) => <p key={i}>{err}</p>)}</div>{error && <button onClick={() => setError('')} aria-label="Dismiss error">×</button>}</div>}
      {(size < 40 || size > 60) && <div className="notice warn">Draft size: standard main decks contain 40–60 cards. {size > 60 ? 'Analysis is unavailable above 60.' : size < hand ? 'Add enough cards for the selected hand size.' : 'Small-deck analysis remains available.'}</div>}
      {tab === 'assignments' ? <>
        <details className="panel import-panel" open={deck.cards.length === 0 || undefined}><summary>Import or load a deck (new build)</summary><div className="import-body"><label>Paste a quantity-based list or annotated JSON<textarea rows={4} value={text} onChange={e => setText(e.target.value)} placeholder={'2 Droll & Lock Bird\n3 Mulcharmy Fuwalos'}/></label><div className="actions wrap"><button className="primary" disabled={!text.trim()} onClick={() => importText(text)}>Import text</button><label className="file-button">Open TXT / JSON<input type="file" accept=".txt,.json,text/plain,application/json" onChange={importFile}/></label><button onClick={() => { if (validWorkspaceAction()) replace(createDemoDeck(), 'Loaded fictional reference deck. All assignments are synthetic.') }}>Load synthetic demo</button></div></div></details>
        <div className="assignment-grid"><section className="panel list-panel"><div className="section-head"><h2>Card library <small>{deck.cards.length}</small></h2><input aria-label="Filter cards" placeholder="Filter names…" value={query} onChange={e => setQuery(e.target.value)}/></div><div className="table-scroll"><table><thead><tr><th>Card name</th><th>Qty</th><th>Access</th><th>Metadata</th></tr></thead><tbody>{deck.cards.map((c,i) => ({c,i})).filter(({c}) => c.name.toLowerCase().includes(query.toLowerCase())).map(({c,i}) => <tr key={i} className={i === selected ? 'selected' : ''}><td><button className="card-name" onClick={() => setSelected(i)}>{c.name || '(Unnamed)'}</button></td><td><NumberSelect label={`Quantity of ${c.name}`} value={c.quantity} options={counts} onChange={v => update(i, { quantity: v ?? 0 })}/></td><td>{fmt(analysis?.cards[i]?.drawProbability, true)}</td><td><span className={`tag ${missingAssignments(c).length ? 'pending' : 'complete'}`}>{missingAssignments(c).length ? 'Incomplete' : 'Assigned'}</span></td></tr>)}</tbody></table>{!deck.cards.length && <p className="empty">Import a deck, load the demo, or add your first card.</p>}</div><form className="add-row" onSubmit={e => { e.preventDefault(); addCard() }}><input aria-label="New card name" placeholder="New card name" value={newName} onChange={e => setNewName(e.target.value)}/><button type="submit" disabled={!newName.trim()}>Add card</button></form></section>
        <section className="panel editor"><div className="section-head"><h2>Assignment editor</h2>{card && <button className="danger" onClick={removeCard}>Remove</button>}</div>{card ? <div className="editor-body"><label>Card name<input value={card.name} onChange={e => update(selected, { name: e.target.value })}/></label><div className="field-grid"><label>Min copies<NumberSelect label="Minimum copies" value={card.minCopies} options={counts} onChange={v => update(selected, { minCopies: v ?? 0 })}/></label><label>Max copies<NumberSelect label="Maximum copies" value={card.maxCopies} options={counts} onChange={v => update(selected, { maxCopies: v ?? 3 })}/></label></div><label>Engine group<input value={card.engineGroup ?? ''} placeholder="Optional" onChange={e => update(selected, { engineGroup: e.target.value || null })}/></label>
          <fieldset><legend>Roles {card.roles === null ? '· Unassigned' : ''}</legend><div className="roles">{ROLES.map(role => <label key={role}><input type="checkbox" checked={card.roles?.includes(role) ?? false} onChange={() => toggleRole(role)}/>{human(role)}</label>)}</div><div className="actions wrap"><button onClick={() => update(selected, { roles: [] })}>No roles</button><button onClick={() => update(selected, { roles: null })}>Mark unknown</button></div></fieldset>
          <div className="field-grid"><label>Utility category<select value={card.utilityCategory ?? ''} onChange={e => update(selected, { utilityCategory: (e.target.value || null) as CardAssignment['utilityCategory'] })}><option value="">Unassigned</option><option value="engine">Engine</option><option value="non-engine">Non-engine</option></select></label><label>Activation timing<select value={card.activationTiming ?? ''} onChange={e => update(selected, { activationTiming: (e.target.value || null) as CardAssignment['activationTiming'] })}><option value="">Unassigned</option><option value="turn-zero">Turn zero</option><option value="own-turn">Own turn</option><option value="both">Both</option></select></label>
          {([['firstCopyUtility','First-copy utility'],['additionalCopyUtility','Additional-copy utility'],['brickSeverity','Brick severity'],['requiredInDeck','Required in deck']] as const).map(([key,label]) => <label key={key}>{label}<NumberSelect label={label} value={card[key]} options={key === 'requiredInDeck' ? counts : weights} unknown onChange={v => update(selected, { [key]: v })}/></label>)}</div>
          <label>Review status<select value={card.reviewStatus} onChange={e => update(selected, { reviewStatus: e.target.value as CardAssignment['reviewStatus'] })}>{['unreviewed','provisional','reviewed'].map(s => <option key={s} value={s}>{human(s)}</option>)}</select></label><label>Assignment reasoning<textarea rows={3} value={card.reasoning} onChange={e => update(selected, { reasoning: e.target.value })}/></label>{missingAssignments(card).length > 0 && <p className="muted">Unassigned: {missingAssignments(card).join(', ')}</p>}</div> : <p className="empty">Select a card to edit its metadata.</p>}</section></div>
      </> : tab === 'reliability' || tab === 'quality' ? (analysis ? <Analytics deck={deck} hand={hand} mode={tab}/> : <section className="panel empty">Import a valid deck with enough cards for the selected hand size.</section>) : <>{analysis ? <><div className="stats-grid"><Stat title="Independent starter access" metric={analysis.independentStarterAccess} percentage description="At least one independent starter."/><Stat title="Hand trap access" metric={analysis.handTrapAccess} percentage description="At least one tagged hand trap in selected hand."/><Stat title="Board breaker access" metric={analysis.boardBreakerAccess} percentage description="At least one tagged board breaker."/><Stat title="Combined garnet reliability" metric={analysis.combinedGarnetAvailability} percentage description="All declared deck-copy requirements remain satisfied."/><Stat title="Engine utility" metric={analysis.engineUtility} description="Expected weighted engine value."/><Stat title="Non-engine utility" metric={analysis.nonEngineUtility} description="Expected weighted non-engine value."/><Stat title="Turn-zero utility" metric={analysis.turnZeroNonEngineUtility} description="Always evaluated using the first five cards."/><Stat title="Expected brick burden" metric={analysis.expectedBrickBurden} description="Expected sum of drawn brick severity."/><Stat title="Slot utility efficiency" metric={analysis.slotUtilityEfficiency} percentage description="Expected total utility divided by 5 × hand size."/></div><section className="panel baseline-panel"><div className="section-head"><h2>Baseline comparison</h2><span className="muted">{baseline?.name ?? 'No baseline captured'}</span></div>{baselineAnalysis ? <div className="table-scroll"><table><thead><tr><th>Metric</th><th>Baseline</th><th>Current</th><th>Change</th></tr></thead><tbody>{([
          ['Starter access','independentStarterAccess',true],['Hand trap access','handTrapAccess',true],['Board breaker access','boardBreakerAccess',true],['Garnet reliability','combinedGarnetAvailability',true],['Engine utility','engineUtility',false],['Non-engine utility','nonEngineUtility',false],['Turn-zero utility','turnZeroNonEngineUtility',false],['Brick burden','expectedBrickBurden',false],['Slot utility efficiency','slotUtilityEfficiency',true]
        ] as const).map(([label,key,percent]) => { const a = baselineAnalysis[key].value; const b = analysis[key].value; const delta = a === null || b === null ? null : b-a; return <tr key={key}><td>{label}</td><td>{fmt(a,percent)}</td><td>{fmt(b,percent)}</td><td>{delta === null ? '—' : `${delta > 0 ? '+' : ''}${(delta*(percent?100:1)).toFixed(percent?2:3)}${percent?' pp':''}`}</td></tr> })}</tbody></table></div> : <p className="empty">{baseline ? 'Baseline cannot be analyzed at this hand size.' : 'Capture a baseline above to compare future edits against a frozen snapshot.'}</p>}</section><section className="panel"><div className="section-head"><h2>Individual card contributions</h2><span className="muted">{hand}-card hand</span></div><div className="table-scroll"><table><thead><tr><th>Card name</th><th>Copies</th><th>Access probability</th><th>Utility</th><th>Brick burden</th><th>Garnet availability</th></tr></thead><tbody>{analysis.cards.map((c,i) => <tr key={i}><td>{c.name}</td><td>{c.quantity}</td><td><div className="prob"><span>{fmt(c.drawProbability,true)}</span><div className="track"><div style={{ width: `${100*c.drawProbability}%` }}/></div></div></td><td>{fmt(c.utility)}</td><td>{fmt(c.brickBurden)}</td><td>{fmt(c.garnetAvailability,true)}</td></tr>)}</tbody></table></div></section><p className="session-note">Probabilities use exact combinatorial counts; weights are subjective assignments. Access does not establish playability or interruption resistance. A dash indicates an unavailable or unassigned metric.</p></> : <section className="panel empty">Analysis unavailable. Resolve validation errors and use a deck of at least {hand} and at most 60 cards.</section>}</>}
    </main>
  </div>
}
export default App
