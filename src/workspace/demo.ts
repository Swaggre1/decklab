import { createCard, createDeck } from '../model/deck'
import type { CardAssignment, Deck } from '../model/deck'

/** A deliberately fictional, fully assigned 40-card reference deck. */
export function createDemoDeck(): Deck {
  const deck = createDeck('Synthetic reference deck')
  function add(name: string, quantity: number, assignment: Partial<CardAssignment>) {
    deck.cards.push({ ...createCard(name, quantity), roles: [], utilityCategory: 'engine',
      firstCopyUtility: 2, additionalCopyUtility: 1, brickSeverity: 0, requiredInDeck: 0,
      activationTiming: 'own-turn', reviewStatus: 'reviewed', reasoning: 'Synthetic test data; not a real card.', ...assignment })
  }
  for (let i = 1; i <= 4; i++) add(`Starter ${i}`, 3, { roles: ['independent-starter'], firstCopyUtility: 5, additionalCopyUtility: 0.5, engineGroup: 'Core' })
  for (let i = 1; i <= 3; i++) add(`Extender ${i}`, 3, { roles: ['extender'], firstCopyUtility: 3, engineGroup: 'Core' })
  add('Required deck target', 1, { roles: ['other-engine'], firstCopyUtility: 0, additionalCopyUtility: 0, brickSeverity: 4, requiredInDeck: 1, engineGroup: 'Core' })
  for (let i = 1; i <= 4; i++) add(`Disruption ${i}`, 3, { roles: ['hand-trap'], utilityCategory: 'non-engine', firstCopyUtility: 4, additionalCopyUtility: 0.5, activationTiming: 'turn-zero' })
  for (let i = 1; i <= 2; i++) add(`Breaker ${i}`, 3, { roles: ['board-breaker'], utilityCategory: 'non-engine', firstCopyUtility: 3, additionalCopyUtility: 1, activationTiming: 'own-turn' })
  return deck
}
