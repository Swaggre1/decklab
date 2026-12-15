import { useState } from 'react'
import { searchLibrary } from './catalog'
import type { LibraryCard, LibrarySnapshot } from './catalog'
import './preview.css'

export function LibraryPreview({ snapshot }: { snapshot: LibrarySnapshot }) {
  const [query, setQuery] = useState('')
  const [type, setType] = useState('')
  const [attribute, setAttribute] = useState('')
  const [level, setLevel] = useState('')
  const [effectText, setEffectText] = useState(false)
  const [selected, setSelected] = useState<LibraryCard | null>(null)
  const [page, setPage] = useState(0)
  const types = [...new Set(snapshot.cards.map(c => c.type))].sort()
  const attributes = [...new Set(snapshot.cards.map(c => c.attribute).filter(Boolean))].sort()
  const matches = searchLibrary(snapshot.cards, { query, type, attribute, level: level === '' ? undefined : Number(level), effectText })
  const pageSize = 48
  const pages = Math.max(1, Math.ceil(matches.length / pageSize))
  return <main className="library-shell">
    <header><div><small>DECKLAB / DEVELOPMENT PREVIEW</small><h1>Card library</h1><p>{snapshot.cards.length.toLocaleString()} Master Duel records · Cached {new Date(snapshot.fetchedAt).toLocaleString()}</p></div><a href="./">Back to DeckLab</a></header>
    <section className="filters" aria-label="Card filters">
      <label>Search<input value={query} placeholder="Name, archetype or passcode" onChange={e => { setQuery(e.target.value); setPage(0) }}/></label>
      <label>Card type<select value={type} onChange={e => { setType(e.target.value); setPage(0) }}><option value="">All types</option>{types.map(t => <option key={t}>{t}</option>)}</select></label>
      <label>Attribute<select value={attribute} onChange={e => { setAttribute(e.target.value); setPage(0) }}><option value="">All attributes</option>{attributes.map(a => <option key={a}>{a}</option>)}</select></label>
      <label>Level / Rank<select value={level} onChange={e => { setLevel(e.target.value); setPage(0) }}><option value="">Any</option>{Array.from({length:13},(_,i) => i).map(n => <option key={n}>{n}</option>)}</select></label>
      <label className="check"><input type="checkbox" checked={effectText} onChange={e => { setEffectText(e.target.checked); setPage(0) }}/> Include effect text</label>
    </section>
    <div className="library-layout"><section><div className="results-bar"><strong>{matches.length.toLocaleString()} results</strong><span>Page {page + 1} of {pages}</span></div>
      <div className="card-grid">{matches.slice(page * pageSize, (page + 1) * pageSize).map(c => <button key={c.id} className={`library-card ${selected?.id === c.id ? 'selected' : ''}`} onClick={() => setSelected(c)}><span className="card-type">{c.type}</span><strong>{c.name}</strong><span>{[c.attribute, c.race, c.level !== null ? `Lv/Rk ${c.level}` : '', c.link !== null ? `Link ${c.link}` : ''].filter(Boolean).join(' · ')}</span></button>)}</div>
      {!matches.length && <p>No matching cards. Try changing the filters.</p>}
      <nav><button disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</button><button disabled={page + 1 >= pages} onClick={() => setPage(p => p + 1)}>Next</button></nav>
    </section><aside className="inspector">{selected ? <><small>SELECTED CARD</small><h2>{selected.name}</h2><p>{selected.type} · ID {selected.id}</p><p>{[selected.attribute, selected.race, selected.archetype].filter(Boolean).join(' · ')}</p><p>{[selected.level !== null ? `Level/Rank ${selected.level}` : '', selected.link !== null ? `Link ${selected.link}` : '', selected.atk !== null ? `ATK ${selected.atk}` : '', selected.def !== null ? `DEF ${selected.def}` : ''].filter(Boolean).join(' · ')}</p><hr/><p className="effect">{selected.description}</p></> : <><h2>Card inspector</h2><p>Select any result to view its information.</p></>}<hr/><small>Provider: <a href="https://ygoprodeck.com/api-guide/">YGOPRODeck</a>. Availability is provider-reported, not a verified current banlist. Artwork and deck editing are not part of this preview.</small></aside></div>
  </main>
}
