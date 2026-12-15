import { validateStrategy } from '../strategy/model'
import type { Strategy } from '../strategy/model'
/** Versioned, JSON-serializable data model. Null means not assigned. */
export const SCHEMA_VERSION = 1 as const
export const ROLES = [
  'independent-starter', 'conditional-starter', 'extender', 'other-engine',
  'hand-trap', 'board-breaker',
] as const
export type CardRole = typeof ROLES[number]
export type UtilityCategory = 'engine' | 'non-engine'
export type ActivationTiming = 'turn-zero' | 'own-turn' | 'both'
export type ReviewStatus = 'unreviewed' | 'provisional' | 'reviewed'

export interface CardAssignment {
  name: string
  quantity: number
  minCopies: number
  maxCopies: number
  engineGroup: string | null
  roles: CardRole[] | null
  utilityCategory: UtilityCategory | null
  firstCopyUtility: number | null
  additionalCopyUtility: number | null
  brickSeverity: number | null
  requiredInDeck: number | null
  activationTiming: ActivationTiming | null
  reasoning: string
  reviewStatus: ReviewStatus
}

export interface GroupConstraint {
  group: string
  minCopies: number
  minDistinctNames: number
}

export interface ExtraDeckCard {
  name: string
  quantity: number
}

export interface Deck {
  schemaVersion: typeof SCHEMA_VERSION
  name: string
  cards: CardAssignment[]
  groupConstraints: GroupConstraint[]
  /** Optional for backwards compatibility with original v1 files. */
  extraDeck?: ExtraDeckCard[]
  /** Explicit deck-specific rules and matchup overrides, optional for older files. */
  strategy?: Strategy
}

/** Defaults are deliberately unclassified rather than strategically neutral. */
export function createCard(name: string, quantity = 1): CardAssignment {
  return {
    name: name.trim(), quantity, minCopies: 0, maxCopies: 3,
    engineGroup: null, roles: null, utilityCategory: null,
    firstCopyUtility: null, additionalCopyUtility: null,
    brickSeverity: null, requiredInDeck: null, activationTiming: null,
    reasoning: '', reviewStatus: 'unreviewed',
  }
}

export function createDeck(name = 'Untitled deck'): Deck {
  return { schemaVersion: SCHEMA_VERSION, name, cards: [], groupConstraints: [] }
}

export function extraDeckSize(deck: Deck): number {
  return (deck.extraDeck ?? []).reduce((sum, card) => sum + card.quantity, 0)
}

export function deckSize(deck: Deck): number {
  return deck.cards.reduce((sum, card) => sum + card.quantity, 0)
}

/** Missing values are reported separately from structural validity. */
export function missingAssignments(card: CardAssignment): string[] {
  const keys = ['roles', 'utilityCategory', 'firstCopyUtility', 'additionalCopyUtility',
    'brickSeverity', 'requiredInDeck', 'activationTiming'] as const
  return keys.filter(key => card[key] === null)
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
function nonempty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}
function integer(value: unknown, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max
}
function weight(value: unknown): boolean {
  return value === null || (typeof value === 'number' && value >= 0 && value <= 5 && Number.isInteger(value * 2))
}
function oneOf(value: unknown, values: readonly string[]): boolean {
  return typeof value === 'string' && values.includes(value)
}

/** Structural validation for untrusted imported JSON. Drafts may be incomplete or infeasible. */
export function validateDeck(value: unknown): string[] {
  if (!record(value)) return ['Deck must be an object']
  const errors: string[] = []
  if (value.schemaVersion !== SCHEMA_VERSION) errors.push('Unsupported schema version')
  if (!nonempty(value.name)) errors.push('Deck name is required')
  const names = new Set<string>()
  if (!Array.isArray(value.cards)) errors.push('Cards must be an array')
  else value.cards.forEach((card: unknown, index: number) => {
    const prefix = `Card ${index + 1}`
    const fail = (message: string) => errors.push(`${prefix}: ${message}`)
    if (!record(card)) { fail('must be an object'); return }
    if (!nonempty(card.name)) fail('name is required')
    else {
      const key = card.name.trim().toLowerCase()
      if (names.has(key)) fail('duplicate card name')
      names.add(key)
    }
    for (const key of ['quantity', 'minCopies', 'maxCopies'] as const) {
      if (!integer(card[key], 3)) fail(`${key} must be an integer from 0 to 3`)
    }
    if (typeof card.minCopies === 'number' && typeof card.maxCopies === 'number' && card.minCopies > card.maxCopies) fail('minCopies exceeds maxCopies')
    if (card.engineGroup !== null && !nonempty(card.engineGroup)) fail('invalid engineGroup')
    if (card.roles !== null && (!Array.isArray(card.roles) || !card.roles.every(role => oneOf(role, ROLES)) || new Set(card.roles).size !== card.roles.length)) fail('invalid or duplicate roles')
    if (card.utilityCategory !== null && !oneOf(card.utilityCategory, ['engine', 'non-engine'])) fail('invalid utilityCategory')
    for (const key of ['firstCopyUtility', 'additionalCopyUtility', 'brickSeverity'] as const) {
      if (!weight(card[key])) fail(`${key} must be null or 0–5 in half-point increments`)
    }
    if (typeof card.firstCopyUtility === 'number' && typeof card.additionalCopyUtility === 'number' && card.additionalCopyUtility > card.firstCopyUtility) fail('additionalCopyUtility exceeds firstCopyUtility')
    if (card.requiredInDeck !== null && !integer(card.requiredInDeck, 3)) fail('invalid requiredInDeck')
    if (card.activationTiming !== null && !oneOf(card.activationTiming, ['turn-zero', 'own-turn', 'both'])) fail('invalid activationTiming')
    if (typeof card.reasoning !== 'string') fail('reasoning must be text')
    if (!oneOf(card.reviewStatus, ['unreviewed', 'provisional', 'reviewed'])) fail('invalid reviewStatus')
  })
  if (value.extraDeck !== undefined) {
    if (!Array.isArray(value.extraDeck)) errors.push('Extra Deck must be an array')
    else {
      let total = 0
      const extraNames = new Set<string>()
      value.extraDeck.forEach((card: unknown, index: number) => {
        if (!record(card) || !nonempty(card.name) || !integer(card.quantity, 3) || card.quantity === 0) {
          errors.push(`Extra Deck card ${index + 1}: invalid name or quantity`); return
        }
        const key = card.name.trim().toLowerCase()
        if (extraNames.has(key)) errors.push(`Extra Deck card ${index + 1}: duplicate name`)
        if (Array.isArray(value.cards) && value.cards.some(c => record(c) && typeof c.name === 'string' && c.name.trim().toLowerCase() === key && typeof c.quantity === 'number' && c.quantity > 0)) errors.push(`Extra Deck card ${index + 1}: also present in Main Deck`)
        extraNames.add(key)
        total += card.quantity
      })
      if (total > 15) errors.push('Extra Deck exceeds 15 cards')
    }
  }
  if (value.strategy !== undefined) errors.push(...validateStrategy(value.strategy))
  const groups = new Set<string>()
  if (!Array.isArray(value.groupConstraints)) errors.push('Group constraints must be an array')
  else value.groupConstraints.forEach((group: unknown, index: number) => {
    if (!record(group) || !nonempty(group.group) || !integer(group.minCopies, 60) || !integer(group.minDistinctNames, 60)) {
      errors.push(`Group constraint ${index + 1}: invalid fields`); return
    }
    if (groups.has(group.group)) errors.push(`Group constraint ${index + 1}: duplicate group`)
    groups.add(group.group)
  })
  return errors
}

/** Convert unknown JSON to a checked Deck, or reject with useful messages. */
export function parseDeck(json: string): Deck {
  const value: unknown = JSON.parse(json)
  const errors = validateDeck(value)
  if (errors.length) throw new Error(errors.join('\n'))
  return value as Deck
}
