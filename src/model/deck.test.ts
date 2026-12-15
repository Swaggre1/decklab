import { describe, expect, it } from 'vitest'
import { createCard, createDeck, deckSize, missingAssignments, parseDeck, validateDeck } from './deck'

function fixture() {
  return { ...createDeck('Synthetic deck'), cards: [createCard('Starter', 3), createCard('Candidate', 0)] }
}

describe('deck metadata', () => {
  it('preserves unknown assignments rather than replacing them with zero', () => {
    const card = createCard('Example')
    expect(missingAssignments(card)).toHaveLength(7)
    expect(missingAssignments({ ...card, brickSeverity: 0, roles: [] })).toHaveLength(5)
  })
  it('allows zero-copy candidates and incomplete drafts', () => {
    expect(validateDeck(fixture())).toEqual([])
    expect(deckSize(fixture())).toBe(3)
  })
  it('round trips versioned JSON', () => {
    const deck = fixture()
    expect(parseDeck(JSON.stringify(deck))).toEqual(deck)
  })
  it('rejects invalid quantities, unknown versions and missing fields', () => {
    expect(validateDeck({ ...fixture(), schemaVersion: 2 })).not.toEqual([])
    expect(validateDeck({ ...fixture(), cards: [{ name: 'Incomplete' }] })).not.toEqual([])
    expect(validateDeck({ ...fixture(), cards: [createCard('Bad', 4)] })).not.toEqual([])
  })
  it('rejects duplicate names and inverted copy bounds', () => {
    expect(validateDeck({ ...fixture(), cards: [createCard('A'), createCard(' a ')] })).not.toEqual([])
    expect(validateDeck({ ...fixture(), cards: [{ ...createCard('A'), minCopies: 3, maxCopies: 1 }] })).not.toEqual([])
  })
  it('allows current quantity outside proposed optimizer bounds', () => {
    expect(validateDeck({ ...fixture(), cards: [{ ...createCard('A', 1), minCopies: 2 }] })).toEqual([])
  })
  it('allows multiple roles, rejects duplicate roles and invalid utility', () => {
    const card = { ...createCard('A'), roles: ['independent-starter', 'extender'], firstCopyUtility: 4.5, additionalCopyUtility: 1 }
    expect(validateDeck({ ...fixture(), cards: [card] })).toEqual([])
    expect(validateDeck({ ...fixture(), cards: [{ ...card, roles: ['extender', 'extender'] }] })).not.toEqual([])
    expect(validateDeck({ ...fixture(), cards: [{ ...card, firstCopyUtility: 4.2 }] })).not.toEqual([])
    expect(validateDeck({ ...fixture(), cards: [{ ...card, additionalCopyUtility: 5 }] })).not.toEqual([])
  })
  it('validates group constraints and permits infeasible garnet requirements for analysis', () => {
    const deck = { ...fixture(), cards: [{ ...createCard('A', 1), requiredInDeck: 2 }], groupConstraints: [{ group: 'Engine A', minCopies: 3, minDistinctNames: 2 }] }
    expect(validateDeck(deck)).toEqual([])
    expect(validateDeck({ ...deck, groupConstraints: [{ group: 'Engine A', minCopies: -1, minDistinctNames: 2 }] })).not.toEqual([])
  })
})
