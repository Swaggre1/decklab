import { describe, expect, it } from 'vitest'
import { createDemoDeck } from './demo'
import { validateDeck, deckSize, missingAssignments } from '../model/deck'
import { analyzeDeck } from '../math/analysis'
import { exportAnnotatedDeck, importDeckText } from '../io/deckFiles'

describe('synthetic workspace fixture', () => {
  it('creates a valid, fully assigned 40-card deck', () => {
    const deck = createDemoDeck()
    expect(validateDeck(deck)).toEqual([])
    expect(deckSize(deck)).toBe(40)
    expect(deck.cards.flatMap(missingAssignments)).toEqual([])
  })
  it('analyzes both hand sizes without crediting the sixth card as turn-zero disruption', () => {
    const deck = createDemoDeck()
    const five = analyzeDeck(deck, 5)
    const six = analyzeDeck(deck, 6)
    expect(five.combinedGarnetAvailability.value).toBeCloseTo(35 / 40)
    expect(six.combinedGarnetAvailability.value).toBeCloseTo(34 / 40)
    expect(six.turnZeroNonEngineUtility.value).toBe(five.turnZeroNonEngineUtility.value)
    expect(five.independentStarterAccess.value).toBeCloseTo(1 - (28*27*26*25*24)/(40*39*38*37*36))
  })
  it('round-trips annotated metadata and analysis', () => {
    const deck = createDemoDeck()
    const imported = importDeckText(exportAnnotatedDeck(deck)).deck
    expect(imported).toEqual(deck)
    expect(analyzeDeck(imported)).toEqual(analyzeDeck(deck))
  })
})
