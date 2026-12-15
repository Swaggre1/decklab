import { describe, expect, it } from 'vitest'
import { analyzeDeck, combinedGarnetAvailability, expectedUtility, garnetAvailability } from './analysis'
import { createCard, createDeck } from '../model/deck'
import type { CardAssignment } from '../model/deck'

function assigned(name: string, quantity: number, overrides: Partial<CardAssignment> = {}): CardAssignment {
  return {...createCard(name,quantity), roles:[], utilityCategory:'engine', firstCopyUtility:0,
    additionalCopyUtility:0, brickSeverity:0, requiredInDeck:0, activationTiming:'own-turn', ...overrides}
}
function fixture() {
  return {...createDeck('Synthetic'), cards:[
    assigned('Starter',3,{roles:['independent-starter'],firstCopyUtility:5,additionalCopyUtility:1}),
    assigned('Disruption',2,{roles:['hand-trap'],utilityCategory:'non-engine',firstCopyUtility:4,additionalCopyUtility:0,activationTiming:'turn-zero'}),
    assigned('Breaker',1,{roles:['board-breaker'],utilityCategory:'non-engine',firstCopyUtility:5}),
    assigned('Garnet A',2,{requiredInDeck:1,brickSeverity:3}),
    assigned('Garnet B',1,{requiredInDeck:1,brickSeverity:5}),
  ]}
}
// Independent reference: enumerate subsets of physical card indices.
function hands(N:number,h:number): number[][] {
  const result:number[][]=[]
  function visit(start:number,hand:number[]) {
    if(hand.length===h){result.push(hand);return}
    for(let i=start;i<N;i++) visit(i+1,[...hand,i])
  }
  visit(0,[]);return result
}
function average<T>(items:T[], f:(item:T)=>number):number {
  return items.reduce((s,x)=>s+f(x),0)/items.length
}

describe('weighted utility and reliability',()=>{
  it('matches enumerated duplicate-adjusted utility across small decks',()=>{
    for(let N=1;N<=9;N++) for(let K=0;K<=Math.min(N,3);K++) for(let h=0;h<=N;h++) {
      const reference=average(hands(N,h),hand=>{const k=hand.filter(i=>i<K).length;return k===0?0:5+(k-1)*0.5})
      expect(expectedUtility(N,K,h,5,0.5)).toBeCloseTo(reference,12)
    }
  })
  it('handles impossible requirements, zero requirements and invalid inputs',()=>{
    expect(garnetAvailability(40,1,5,2)).toBe(0)
    expect(garnetAvailability(40,1,5,0)).toBe(1)
    expect(garnetAvailability(40,1,5,1)).toBeCloseTo(0.875,12)
    expect(garnetAvailability(0,0,0,0)).toBe(1)
    expect(()=>expectedUtility(40,2,5,2,3)).toThrow()
    expect(()=>combinedGarnetAvailability(5,2,[{quantity:3,requiredInDeck:1},{quantity:3,requiredInDeck:1}])).toThrow()
  })
  it('matches independent joint garnet enumeration',()=>{
    for(let N=2;N<=9;N++) for(let a=1;a<=Math.min(3,N-1);a++) for(let b=1;b<=Math.min(3,N-a);b++) for(let h=0;h<=N;h++) {
      const reference=average(hands(N,h),hand=>Number(hand.filter(i=>i<a).length<a && hand.filter(i=>i>=a&&i<a+b).length<b))
      expect(combinedGarnetAvailability(N,h,[{quantity:a,requiredInDeck:1},{quantity:b,requiredInDeck:1}])).toBeCloseTo(reference,12)
    }
    expect(combinedGarnetAvailability(40,5,[])).toBe(1)
    expect(combinedGarnetAvailability(40,5,[{quantity:0,requiredInDeck:1}])).toBe(0)
  })
  it('matches an entire synthetic deck using independently scored hands',()=>{
    const deck=fixture(), result=analyzeDeck(deck,5), sample=hands(9,5)
    const utility=average(sample,hand=>{const a=hand.filter(i=>i<3).length;return (a?5+a-1:0)+(hand.some(i=>i===3||i===4)?4:0)+(hand.includes(5)?5:0)})
    expect(result.totalUtility.value).toBeCloseTo(utility,12)
    expect(result.engineUtility.value!+result.nonEngineUtility.value!).toBeCloseTo(utility,12)
    expect(result.expectedBrickBurden.value).toBeCloseTo(average(sample,hand=>3*hand.filter(i=>i===6||i===7).length+5*Number(hand.includes(8))),12)
    expect(result.combinedGarnetAvailability.value).toBeCloseTo(average(sample,hand=>Number(!hand.includes(8)&&!(hand.includes(6)&&hand.includes(7)))),12)
    expect(result.independentStarterAccess.value).toBeCloseTo(average(sample,hand=>Number(hand.some(i=>i<3))),12)
    expect(result.slotUtilityEfficiency.value).toBeCloseTo(utility/25,12)
  })
  it('uses only five cards and eligible non-engine for turn-zero utility',()=>{
    const deck=fixture(), five=analyzeDeck(deck,5), six=analyzeDeck(deck,6)
    expect(six.turnZeroNonEngineUtility.value).toBe(five.turnZeroNonEngineUtility.value)
    expect(five.turnZeroNonEngineUtility.value).toBeCloseTo(average(hands(9,5),hand=>hand.some(i=>i===3||i===4)?4:0),12)
    expect(six.nonEngineUtility.value!).toBeGreaterThan(five.nonEngineUtility.value!)
  })
  it('reports missing metadata without treating it as zero',()=>{
    const deck=fixture();deck.cards[0]=createCard('Unknown',3)
    const result=analyzeDeck(deck)
    expect(result.totalUtility).toEqual({value:null,missing:['Unknown']})
    expect(result.expectedBrickBurden.value).toBeNull()
    expect(result.independentStarterAccess.value).toBeNull()
    expect(result.combinedGarnetAvailability.value).toBeNull()
    deck.cards.push(createCard('Unused candidate',0))
    expect(analyzeDeck(deck).totalUtility.missing).toEqual(['Unknown'])
  })
  it('does not double count multi-role cards and ignores absent unknown candidates',()=>{
    const deck=fixture();deck.cards[0].roles=['independent-starter','extender'];deck.cards.push(createCard('Unused',0))
    const result=analyzeDeck(deck), baseline=analyzeDeck(fixture())
    expect(result.totalUtility).toEqual(baseline.totalUtility)
    expect(result.independentStarterAccess).toEqual(baseline.independentStarterAccess)
    expect(result.combinedGarnetAvailability).toEqual(baseline.combinedGarnetAvailability)
  })
})
