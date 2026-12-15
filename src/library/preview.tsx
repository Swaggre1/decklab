import { createRoot } from 'react-dom/client'
import { parseLibrary } from './catalog'
import { LibraryPreview } from './LibraryPreview'

const element = document.getElementById('library-root')
if (!element) throw new Error('Missing library root')
const root = createRoot(element)
root.render(<main className="library-shell"><h1>Loading cached card library…</h1></main>)
async function load() {
  try {
    const response = await fetch('./card-library.local.json')
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const snapshot = parseLibrary(await response.json())
    root.render(<LibraryPreview snapshot={snapshot}/>)
  } catch (error) {
    root.render(<main className="library-shell"><h1>Card library unavailable</h1><p>Run <code>node scripts/fetch-card-library.mjs</code> in your project terminal, then reload this page.</p><p>{error instanceof Error ? error.message : String(error)}</p><a href="./">Back to DeckLab</a></main>)
  }
}
void load()
