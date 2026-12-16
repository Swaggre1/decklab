import { createCard, createDeck, deckSize, parseDeck, validateDeck } from '../model/deck'
import type { Deck } from '../model/deck'
import type { LibraryCard } from '../library/catalog'
import { createImportResolver } from '../library/importNames'
import { extraDeckEligible, mainDeckEligible } from '../library/deckBridge'

export interface DeckImport {
  deck: Deck
  format: 'plain-text' | 'annotated-json'
  warnings: string[]
}

function sizeWarnings(deck: Deck): string[] {
  const size = deckSize(deck)
  return size < 40 || size > 60
    ? [`Main deck contains ${size} cards; standard main decks contain 40–60. Draft retained.`]
    : []
}

/** With a catalog, resolve names and route known cards by type. Without one, retain explicit named quantities for legacy exchange. */
export function importDeckText(text: string, name = 'Imported deck', library: readonly LibraryCard[] = []): DeckImport {
  const clean = text.replace(/^\uFEFF/, '').trim()
  if (!clean) throw new Error('Deck file is empty')
  if (clean.startsWith('{') || (clean.startsWith('[') && !/^\[(?:main|extra|side)(?:\s+deck)?(?:\s*[:–-]?\s*\(?\d+\)?)?\]/i.test(clean))) {
    const deck = parseDeck(clean)
    return { deck, format: 'annotated-json', warnings: sizeWarnings(deck) }
  }
  const deck = createDeck(name.trim() || 'Imported deck')
  const resolve = library.length ? createImportResolver(library) : null
  let moved = 0
  const warnings: string[] = []
  const seen = new Map<string, number>()
  const errors: string[] = []
  let section: 'main' | 'extra' | 'side' = 'main'
  let skipped = 0
  const extraSeen = new Map<string, number>()
  for (const [index, raw] of clean.split(/\r?\n/).entries()) {
    const line = raw.trim()
    if (!line) continue
    const header = line.replace(/^#+\s*/, '').replace(/^\[|\]$/g, '').replace(/:\s*$/, '').trim()
      .match(/^(main|extra|side)(?:\s+deck)?(?:\s*[:–-]?\s*\(?\d+\)?)?$/i)
    if (header) { section = header[1].toLowerCase() as 'main' | 'extra' | 'side'; continue }
    if (/^!side$/i.test(line)) { section='side'; continue }
    if (/^#(?:main|extra|side)\b/i.test(line)) {
      errors.push(`Line ${index + 1}: unsupported deck format; use names and quantities, not card IDs`)
      continue
    }
    if (line.startsWith('#') || line.startsWith('//')) continue
    if (section === 'side') { skipped++; continue }
    // Accept 3 Card, 3x Card, 3 x Card, Card x3, Card × 3.
    const exactName = resolve && library.some(c=>c.name.trim().toLowerCase()===line.toLowerCase())
    const prefix = exactName ? null : line.match(/^(\d+)\s*[x×]\s*(.+)$/i) ?? line.match(/^(\d+)\s+(.+)$/)
    const suffix = exactName ? null : line.match(/^(.+?)\s+[x×]\s*(\d+)$/i)
    const quantity = Number(prefix?.[1] ?? suffix?.[2] ?? (resolve ? 1 : NaN))
    let cardName = (prefix?.[2] ?? suffix?.[1] ?? (resolve ? line : '')).trim()
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 3 || !cardName || (!resolve && /^\d+$/.test(cardName))) {
      errors.push(`Line ${index + 1}: expected 1–3 copies and a card name: ${line}`)
      continue
    }
    let actualSection = section
    if (resolve) {
      try {
        const record = resolve(cardName)
        if (!mainDeckEligible(record) && !extraDeckEligible(record)) throw Error(`${record.name} cannot be put in a deck.`)
        cardName = record.name
        actualSection = extraDeckEligible(record) ? 'extra' : 'main'
        if (actualSection !== section) moved += quantity
      } catch (error) { errors.push(`Line ${index + 1}: ${error instanceof Error ? error.message : String(error)}`); continue }
    }
    const key = cardName.toLowerCase()
    if (actualSection === 'extra') {
      const extra = deck.extraDeck ?? (deck.extraDeck = [])
      const prior = extraSeen.get(key)
      if (prior === undefined) { extraSeen.set(key, extra.length); extra.push({name: cardName, quantity}) }
      else if (extra[prior].quantity + quantity > 3) errors.push(`Line ${index + 1}: more than 3 copies of ${cardName}`)
      else extra[prior].quantity += quantity
      continue
    }
    const prior = seen.get(key)
    if (prior !== undefined) {
      const card = deck.cards[prior]
      if (card.quantity + quantity > 3) errors.push(`Line ${index + 1}: more than 3 copies of ${card.name}`)
      else card.quantity += quantity
    } else {
      seen.set(key, deck.cards.length)
      deck.cards.push(createCard(cardName, quantity))
    }
  }
  if (!deck.cards.length) errors.push('No main-deck card names found')
  errors.push(...validateDeck(deck))
  if (resolve && deckSize(deck)>60) errors.push(`Main Deck contains ${deckSize(deck)} cards after routing; maximum is 60.`)
  if (errors.length) throw new Error(errors.join('\n'))
  if (moved) warnings.push(`Corrected deck zone for ${moved} card copies using the catalog.`)
  if (skipped) warnings.push(`Ignored ${skipped} line(s) in Side Deck section; only the Main Deck is analyzed.`)
  return { deck, format: 'plain-text', warnings: [...warnings, ...sizeWarnings(deck)] }
}

/** Lossless versioned JSON, suitable for a .txt or .json file. */
export function exportAnnotatedDeck(deck: Deck): string {
  const errors = validateDeck(deck)
  if (errors.length) throw new Error(errors.join('\n'))
  return JSON.stringify(deck, null, 2) + '\n'
}

/** Human-readable current Main and Extra Deck; metadata and zero-copy candidates are excluded. */
export function exportPlainDeck(deck: Deck): string {
  const errors = validateDeck(deck)
  if (errors.length) throw new Error(errors.join('\n'))
  const active = deck.cards.filter(c => c.quantity > 0)
  if (!active.length) throw new Error('No main-deck cards to export')
  if (active.some(c => /[\r\n]/.test(c.name) || /^\d+$/.test(c.name.trim()))) throw new Error('Card name cannot be represented in plain-text format')
  const extra = deck.extraDeck ?? []
  if (extra.some(c => /[\r\n]/.test(c.name) || /^\d+$/.test(c.name.trim()))) throw new Error('Extra Deck card name cannot be represented in plain-text format')
  const mainText = active.map(c => `${c.quantity} ${c.name.trim()}`).join('\n') + '\n'
  return extra.length ? `Main Deck:\n${mainText}\nExtra Deck:\n${extra.map(c => `${c.quantity} ${c.name.trim()}`).join('\n')}\n` : mainText
}
