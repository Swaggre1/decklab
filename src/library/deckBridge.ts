import { createCard, deckSize, extraDeckSize } from '../model/deck'
import type { Deck } from '../model/deck'
import type { LibraryCard } from './catalog'

const key = (name: string) => name.trim().toLowerCase()
export function mainDeckEligible(card: LibraryCard): boolean {
  return !extraDeckEligible(card) && !/token|skill/i.test(card.type)
}
export function extraDeckEligible(card: LibraryCard): boolean {
  return /fusion|synchro|xyz|link/i.test(card.type) && !/token|skill/i.test(card.type)
}
export function extraQuantityFor(deck: Deck, name: string): number {
  return deck.extraDeck?.find(c => key(c.name) === key(name))?.quantity ?? 0
}
export function changeExtraQuantity(deck: Deck, name: string, delta: 1 | -1): Deck {
  const current = extraQuantityFor(deck, name)
  const next = current + delta
  if (next < 0 || next > 3) throw new Error('Extra Deck quantity must be between zero and three.')
  if (delta === 1 && extraDeckSize(deck) >= 15) throw new Error('Extra Deck already has 15 cards.')
  if (delta === 1 && deck.cards.some(c => key(c.name) === key(name) && c.quantity > 0)) throw new Error('Remove this card from the Main Deck first.')
  const rows = deck.extraDeck ?? []
  return { ...deck, extraDeck: current === 0 ? [...rows, {name, quantity: next}] : rows.map(c => key(c.name) === key(name) ? {...c, quantity: next} : c).filter(c => c.quantity > 0) }
}
export function quantityFor(deck: Deck, card: LibraryCard): number {
  return deck.cards.find(c => key(c.name) === key(card.name))?.quantity ?? 0
}
/** Keep zero-copy rows so strategic assignments survive removing/re-adding a card. */
export function changeLibraryQuantity(deck: Deck, card: LibraryCard, delta: 1 | -1): Deck {
  if (!mainDeckEligible(card)) throw new Error('This card is not supported in the Main Deck editor.')
  if (delta === 1 && extraQuantityFor(deck, card.name)) throw new Error('Remove this card from the Extra Deck first.')
  if (delta === 1 && deckSize(deck) >= 60) throw new Error('Main Deck already has 60 cards.')
  const current = quantityFor(deck, card)
  const next = current + delta
  if (next < 0 || next > 3) throw new Error('Quantity must be between zero and three.')
  const index = deck.cards.findIndex(c => key(c.name) === key(card.name))
  if (index < 0) return { ...deck, cards: [...deck.cards, createCard(card.name, next)] }
  return { ...deck, cards: deck.cards.map((c,i) => i === index ? { ...c, quantity: next } : c) }
}
export function indexLibrary(cards: readonly LibraryCard[]): Map<string, LibraryCard | null> {
  const index = new Map<string, LibraryCard | null>()
  for (const card of cards) {
    const k = key(card.name)
    index.set(k, index.has(k) ? null : card)
  }
  return index
}
export function lookupLibrary(index: ReadonlyMap<string, LibraryCard | null>, name: string): LibraryCard | null {
  return index.get(key(name)) ?? null
}
