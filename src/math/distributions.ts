import { deckSize, validateDeck } from '../model/deck'
import type { CardAssignment, Deck } from '../model/deck'
import { combinations } from './probability'

export type Distribution = { probabilities: number[] | null; missing: string[]; step: number }
export type Score = (card: CardAssignment, drawn: number) => number | null

function check(deck: Deck, h: number) {
  const errors = validateDeck(deck)
  if (errors.length) throw new Error(errors.join('\n'))
  const n = deckSize(deck)
  if (!Number.isInteger(h) || h < 0 || h > 6 || h > n || n > 60) throw new RangeError('Require 0 <= hand <= 6, hand <= deck <= 60')
  return n
}
/** Scores are nonnegative integer units. Count physical hands by drawn slots and score. */
export function scoreDistribution(deck: Deck, h: number, score: Score, step = 1): Distribution {
  const n = check(deck, h)
  if (!Number.isFinite(step) || step <= 0) throw new RangeError('Invalid score step')
  const cards = deck.cards.filter(c => c.quantity > 0).map(c => ({card:c, scores:Array.from({length:Math.min(c.quantity,h)+1}, (_,k) => k === 0 ? 0 : score(c,k))}))
  const missing = cards.filter(c => c.scores.includes(null)).map(c => c.card.name)
  if (missing.length) return {probabilities:null,missing,step}
  let dp = Array.from({length:h+1}, () => new Map<number,bigint>())
  dp[0].set(0,1n)
  for (const {card,scores} of cards) {
    const next = Array.from({length:h+1}, () => new Map<number,bigint>())
    for (let j=0;j<=h;j++) for (const [s,ways] of dp[j]) for (let k=0;k<scores.length && j+k<=h;k++) {
      const v = scores[k]!
      if (!Number.isSafeInteger(v) || v < 0 || v > 60) throw new RangeError('Invalid score units')
      next[j+k].set(s+v,(next[j+k].get(s+v) ?? 0n)+ways*combinations(card.quantity,k))
    }
    dp = next
  }
  const denominator = Number(combinations(n,h))
  const max = Math.max(0,...dp[h].keys())
  return {probabilities:Array.from({length:max+1},(_,s)=>Number(dp[h].get(s) ?? 0n)/denominator),missing:[],step}
}
export const starterNames: Score = (c,k) => c.roles === null ? null : Number(k>0 && c.roles.includes('independent-starter'))
export const starterCopies: Score = (c,k) => c.roles === null ? null : c.roles.includes('independent-starter') ? k : 0
export const duplicateCopies: Score = (_c,k) => Math.max(0,k-1)
export const brickCopies: Score = (c,k) => c.brickSeverity === null ? null : c.brickSeverity > 0 ? k : 0
export const nonEngineCopies: Score = (c,k) => c.utilityCategory === null ? null : c.utilityCategory === 'non-engine' ? k : 0
export const utilityUnits: Score = (c,k) => c.firstCopyUtility === null || (k>1 && c.additionalCopyUtility === null) ? null : 2*(c.firstCopyUtility+(k-1)*(c.additionalCopyUtility ?? 0))
export const brickUnits: Score = (c,k) => c.brickSeverity === null ? null : 2*c.brickSeverity*k
export function tail(d: Distribution, minimum: number): number | null {
  return d.probabilities === null ? null : d.probabilities.reduce((s,p,i)=>s+(i*d.step>=minimum?p:0),0)
}
/** Joint event; role overlap is allowed. State is capped at each requested threshold. */
export function balancedHand(deck: Deck,h: number,minStarters: number,minNonEngine: number) {
  const n = check(deck,h)
  for (const x of [minStarters,minNonEngine]) if (!Number.isInteger(x)||x<0||x>h) throw new RangeError('Invalid threshold')
  const missing = deck.cards.filter(c=>c.quantity>0 && ((minStarters>0 && c.roles===null)||(minNonEngine>0 && c.utilityCategory===null))).map(c=>c.name)
  if (missing.length) return {value:null,missing}
  const width = minNonEngine+1
  let dp = Array.from({length:h+1},()=>Array<bigint>((minStarters+1)*width).fill(0n))
  dp[0][0]=1n
  for (const c of deck.cards) {
    if (!c.quantity) continue
    const next=dp.map(row=>row.map(()=>0n))
    for (let j=0;j<=h;j++) for(let a=0;a<=minStarters;a++) for(let b=0;b<=minNonEngine;b++) {
      const ways=dp[j][a*width+b]
      if (!ways) continue
      for(let k=0;k<=Math.min(c.quantity,h-j);k++) {
        const aa=Math.min(minStarters,a+(k>0 && c.roles?.includes('independent-starter')?1:0))
        const bb=Math.min(minNonEngine,b+(c.utilityCategory==='non-engine'?k:0))
        next[j+k][aa*width+bb]+=ways*combinations(c.quantity,k)
      }
    }
    dp=next
  }
  return {value:Number(dp[h][minStarters*width+minNonEngine])/Number(combinations(n,h)),missing:[]}
}
