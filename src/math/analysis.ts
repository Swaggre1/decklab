import { deckSize, validateDeck } from '../model/deck'
import type { Deck, CardAssignment } from '../model/deck'
import { combinations, drawDistribution, probabilityAtLeast } from './probability'

export interface Metric {
  value: number | null
  missing: string[]
}
export interface CardContribution {
  name: string
  quantity: number
  drawProbability: number
  expectedCopies: number
  utility: number | null
  brickBurden: number | null
  garnetAvailability: number | null
}

function metric(values: {name: string; value: number | null}[]): Metric {
  const missing = values.filter(v => v.value === null).map(v => v.name)
  return { value: missing.length ? null : values.reduce((sum, v) => sum + (v.value ?? 0), 0), missing }
}

/** Expected weighted utility, with diminishing returns for additional copies. */
export function expectedUtility(N: number, K: number, h: number, w: number, d: number): number {
  const p = probabilityAtLeast(N, K, h, 1)
  if (!Number.isFinite(w) || !Number.isFinite(d) || d < 0 || w < d || w > 5) throw new RangeError('Require 0 <= d <= w <= 5')
  const expected = N === 0 ? 0 : h * K / N
  return w * p + d * (expected - p)
}

/** Probability that at least r copies remain after the opening hand. */
export function garnetAvailability(N: number, K: number, h: number, r: number): number {
  const dist = drawDistribution(N, K, h)
  if (!Number.isSafeInteger(r) || r < 0) throw new RangeError('Required copies must be a nonnegative integer')
  if (r > K) return 0
  if (r === 0) return 1
  return dist.slice(0, K-r+1).reduce((a,b) => a+b, 0)
}

/** Joint reliability: count physical hands satisfying every declared copy requirement. */
export function combinedGarnetAvailability(N: number, h: number, requirements: readonly {quantity: number; requiredInDeck: number}[]): number {
  // Reuse the existing draw validator, even for an empty requirements list.
  probabilityAtLeast(N, 0, h, 0)
  let total = 0
  for (const {quantity: q, requiredInDeck: r} of requirements) {
    if (!Number.isSafeInteger(q) || q < 0 || !Number.isSafeInteger(r) || r < 0) throw new RangeError('Invalid garnet requirement')
    total += q
  }
  if (total > N) throw new RangeError('Garnet groups must be disjoint and fit in the deck')
  if (requirements.some(x => x.requiredInDeck > x.quantity)) return 0
  let counts = Array<bigint>(h+1).fill(0n)
  counts[0] = 1n
  for (const {quantity: q, requiredInDeck: r} of [...requirements, {quantity: N-total, requiredInDeck: 0}]) {
    const next = Array<bigint>(h+1).fill(0n)
    for (let drawn = 0; drawn <= h; drawn++) {
      for (let k = 0; k <= Math.min(q-r, h-drawn); k++) {
        next[drawn+k] += counts[drawn] * combinations(q,k)
      }
    }
    counts = next
  }
  return Number(counts[h]) / Number(combinations(N,h))
}

function cardUtility(card: CardAssignment, N: number, h: number): number | null {
  if (card.quantity === 0 || h === 0) return 0
  if (card.firstCopyUtility === null) return null
  if (card.quantity > 1 && h > 1 && card.additionalCopyUtility === null) return null
  return expectedUtility(N, card.quantity, h, card.firstCopyUtility, card.additionalCopyUtility ?? 0)
}

function categorized(card: CardAssignment, utility: number | null, category: 'engine' | 'non-engine'): number | null {
  if (card.quantity === 0 || utility === 0) return 0
  if (card.utilityCategory === null) return null
  return card.utilityCategory === category ? utility : 0
}

/** Five- or six-card snapshot. Generic utility is not restricted by timing. */
export function analyzeDeck(deck: Deck, handSize = 5) {
  const errors = validateDeck(deck)
  if (errors.length) throw new Error(errors.join('\n'))
  const N = deckSize(deck)
  probabilityAtLeast(N, 0, handSize, 0)
  const cards: CardContribution[] = deck.cards.map(card => {
    const expectedCopies = N === 0 ? 0 : handSize * card.quantity / N
    return {
      name: card.name, quantity: card.quantity,
      drawProbability: probabilityAtLeast(N, card.quantity, handSize, 1), expectedCopies,
      utility: cardUtility(card,N,handSize),
      brickBurden: expectedCopies === 0 ? 0 : card.brickSeverity === null ? null : card.brickSeverity * expectedCopies,
      garnetAvailability: card.requiredInDeck === null ? null : garnetAvailability(N,card.quantity,handSize,card.requiredInDeck),
    }
  })
  const totalUtility = metric(cards.map(c => ({name:c.name,value:c.utility})))
  const engineUtility = metric(cards.map((c,i) => ({name:c.name,value:categorized(deck.cards[i],c.utility,'engine')})))
  const nonEngineUtility = metric(cards.map((c,i) => ({name:c.name,value:categorized(deck.cards[i],c.utility,'non-engine')})))
  const expectedBrickBurden = metric(cards.map(c => ({name:c.name,value:c.brickBurden})))
  const unknownRoles = deck.cards.filter(c => c.quantity > 0 && c.roles === null).map(c => c.name)
  const roleAccess = (role: 'independent-starter' | 'hand-trap' | 'board-breaker'): Metric => ({
    value: unknownRoles.length ? null : probabilityAtLeast(N,deck.cards.filter(c => c.roles?.includes(role)).reduce((sum,c) => sum+c.quantity,0),handSize,1),
    missing: unknownRoles,
  })
  const missingGarnets = deck.cards.filter(c => c.quantity > 0 && c.requiredInDeck === null).map(c => c.name)
  const requirements = deck.cards.flatMap(c => c.requiredInDeck !== null && c.requiredInDeck > 0 ? [{quantity:c.quantity,requiredInDeck:c.requiredInDeck}] : [])
  const combinedReliability: Metric = {value:missingGarnets.length ? null : combinedGarnetAvailability(N,handSize,requirements),missing:missingGarnets}
  // Never count the sixth card as turn-zero disruption. Synthetic decks smaller than five
  // have no standard opening hand, so this metric is unavailable.
  const turnZeroUtility: Metric = N < 5 ? {value:null,missing:[]} : metric(deck.cards.map(c => {
    const u = categorized(c,cardUtility(c,N,5),'non-engine')
    const value = u === 0 || c.activationTiming === 'own-turn' ? 0 : c.activationTiming === null ? null : u
    return {name:c.name,value}
  }))
  return {deckSize:N,handSize,cards,totalUtility,engineUtility,nonEngineUtility,expectedBrickBurden,
    independentStarterAccess:roleAccess('independent-starter'),handTrapAccess:roleAccess('hand-trap'),boardBreakerAccess:roleAccess('board-breaker'),
    combinedGarnetAvailability:combinedReliability,turnZeroNonEngineUtility:turnZeroUtility,
    slotUtilityEfficiency:{value:totalUtility.value === null || handSize === 0 ? null : totalUtility.value/(5*handSize),missing:totalUtility.missing} as Metric,
  }
}
