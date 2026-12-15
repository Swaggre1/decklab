import type { Deck } from '../model/deck'
import type { LibraryCard } from './catalog'
import { changeExtraQuantity, changeLibraryQuantity, extraDeckEligible, lookupLibrary, mainDeckEligible } from './deckBridge'

export type DeckZone = 'main' | 'extra'
/** A library drop adds exactly one copy, only to its legal zone. */
export function addToZone(deck: Deck, card: LibraryCard, zone: DeckZone): Deck {
  if (zone === 'extra' && extraDeckEligible(card)) return changeExtraQuantity(deck, card.name, 1)
  if (zone === 'main' && mainDeckEligible(card)) return changeLibraryQuantity(deck, card, 1)
  throw new Error(`This card cannot be added to the ${zone === 'main' ? 'Main' : 'Extra'} Deck.`)
}

/** Never guess an ambiguous or unmatched name; only request artwork for actual copies. */
export function deckArtworkIds(deck: Deck, index: ReadonlyMap<string, LibraryCard | null>, cached: ReadonlySet<number>): {ids: number[]; unmatched: string[]} {
  const ids = new Set<number>()
  const unmatched = new Set<string>()
  for (const row of [...deck.cards, ...(deck.extraDeck ?? [])]) {
    if (row.quantity <= 0) continue
    const record = lookupLibrary(index, row.name)
    if (!record) unmatched.add(row.name)
    else if (!cached.has(record.id)) ids.add(record.id)
  }
  return {ids: [...ids], unmatched: [...unmatched]}
}
