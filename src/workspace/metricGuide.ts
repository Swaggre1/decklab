import type { MetricKey } from '../optimization/search'

export const metricGuide: Record<MetricKey, {label:string; help:string}> = {
  turnZeroNonEngineUtility: {label:'Disruption before your first turn',help:'Average assigned non-engine points from the first five cards that can be used on the opponent’s first turn. The sixth card never counts.'},
  nonEngineUtility: {label:'Non-engine hand value',help:'Average assigned points from non-engine cards in the selected hand, after duplicate penalties.'},
  engineUtility: {label:'Engine hand value',help:'Average assigned points from engine cards in the selected hand, after duplicate penalties.'},
  independentStarterAccess: {label:'Open an independent starter',help:'Chance to draw at least one card tagged independent starter. Does not account for interruption or garnets.'},
  combinedGarnetAvailability: {label:'Keep required cards in deck',help:'Chance that every assigned minimum remaining-in-deck condition is satisfied.'},
  handTrapAccess: {label:'Open a hand trap',help:'Chance to draw at least one tagged hand trap in the selected hand. Six-card access is not turn-zero access.'},
  boardBreakerAccess: {label:'Open a board breaker',help:'Chance to draw at least one tagged board breaker in the selected hand.'},
  expectedBrickBurden: {label:'Brick burden',help:'Average sum of assigned brick-severity points drawn. Lower is better; this is not the probability of an unplayable hand.'},
  slotUtilityEfficiency: {label:'Weighted slot efficiency',help:'Average total utility divided by the theoretical maximum of five points per card.'},
  totalUtility: {label:'Total weighted hand value',help:'Average combined engine and non-engine points. This is a subjective scoring model, not win rate.'},
}
