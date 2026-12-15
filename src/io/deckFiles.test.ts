import { describe, expect, it } from 'vitest'
import { createCard, createDeck, deckSize } from '../model/deck'
import { importDeckText, exportAnnotatedDeck, exportPlainDeck } from './deckFiles'

describe('deck file import/export', () => {
  it('imports count-first and count-last formats, BOM and Windows line endings', () => {
    const result = importDeckText('\uFEFF2 Droll & Lock Bird\r\n3x Mulcharmy Fuwalos\r\nMaxx "C" × 1', 'Test')
    expect(result.format).toBe('plain-text')
    expect(result.deck.name).toBe('Test')
    expect(result.deck.cards.map(c => [c.name, c.quantity])).toEqual([['Droll & Lock Bird',2],['Mulcharmy Fuwalos',3],['Maxx "C"',1]])
    expect(deckSize(result.deck)).toBe(6)
  })
  it('leaves strategic metadata unknown', () => {
    expect(importDeckText('1 A').deck.cards[0]).toEqual(createCard('A'))
  })
  it('merges repeated case-insensitive names and rejects totals above three', () => {
    expect(importDeckText('1 A\n2 a').deck.cards).toEqual([createCard('A',3)])
    expect(() => importDeckText('2 A\n2 a')).toThrow(/more than 3/)
  })
  it('preserves Extra Deck and excludes Side Deck with a warning', () => {
    const result = importDeckText('Main Deck (3)\n3 A\nExtra Deck:\n1 B\n[Side Deck]\n2 C')
    expect(result.deck.cards).toEqual([createCard('A',3)])
    expect(result.deck.extraDeck).toEqual([{name:'B',quantity:1}])
    expect(result.warnings.join(' ')).toContain('Ignored 1')
  })
  it('reports malformed lines rather than returning a partially imported deck', () => {
    for (const bad of ['4 A','0 A','A','1.5 A','1 12345678','2','']) expect(() => importDeckText(bad)).toThrow()
    expect(() => importDeckText('1 A\nmalformed')).toThrow(/Line 2/)
  })
  it('allows draft sizes, while warning outside the standard range', () => {
    expect(importDeckText('1 A').warnings).toHaveLength(1)
    expect(importDeckText(Array.from({length: 20}, (_,i) => `2 Card ${i}`).join('\n')).warnings).toEqual([])
    expect(importDeckText(Array.from({length: 21}, (_,i) => `3 Card ${i}`).join('\n')).warnings).toHaveLength(1)
  })
  it('round trips annotated metadata, constraints and zero-copy candidates', () => {
    const deck = { ...createDeck('Example'), cards: [{ ...createCard('A',2), roles: ['independent-starter' as const], engineGroup: 'Group', firstCopyUtility: 4.5, additionalCopyUtility: 0.5, reasoning: 'Keep this exact text' }, createCard('B',0)], groupConstraints: [{group:'Group', minCopies:2, minDistinctNames:1}] }
    const result = importDeckText(exportAnnotatedDeck(deck))
    expect(result.format).toBe('annotated-json')
    expect(result.deck).toEqual(deck)
  })
  it('rejects corrupt and unsupported JSON without falling back to plain text', () => {
    for (const bad of ['{bad json','[]','{"schemaVersion":2}']) expect(() => importDeckText(bad)).toThrow()
  })
  it('exports plain text without metadata or inactive candidates', () => {
    const deck = { ...createDeck(), cards:[createCard('A',3),createCard('B',0),createCard('C',1)] }
    expect(exportPlainDeck(deck)).toBe('3 A\n1 C\n')
    expect(importDeckText(exportPlainDeck(deck)).deck.cards).toEqual([createCard('A',3),createCard('C',1)])
  })
  it('rejects structurally invalid exports and empty plain-text decks', () => {
    const bad = {...createDeck(), cards:[createCard('A',4)]}
    expect(() => exportAnnotatedDeck(bad)).toThrow()
    expect(() => exportPlainDeck(bad)).toThrow()
    expect(() => exportPlainDeck(createDeck())).toThrow()
  })
})
