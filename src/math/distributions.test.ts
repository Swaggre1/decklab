import { describe,it,expect } from 'vitest'
import { createCard,createDeck } from '../model/deck'
import { analyzeDeck } from './analysis'
import { scoreDistribution,starterNames,starterCopies,duplicateCopies,brickCopies,nonEngineCopies,utilityUnits,brickUnits,balancedHand,tail } from './distributions'
import type { Score } from './distributions'
import { createDemoDeck } from '../workspace/demo'
const deck={...createDeck('Small'),cards:[
  {...createCard('A',2),roles:['independent-starter'] as const,utilityCategory:'non-engine' as const,firstCopyUtility:5,additionalCopyUtility:0,brickSeverity:0},
  {...createCard('B',2),roles:['independent-starter'] as const,utilityCategory:'engine' as const,firstCopyUtility:4,additionalCopyUtility:1,brickSeverity:1},
  {...createCard('C',2),roles:[] as const,utilityCategory:'non-engine' as const,firstCopyUtility:3,additionalCopyUtility:1,brickSeverity:0},
].map(c=>({...c,roles:[...c.roles]}))}
const physical=deck.cards.flatMap((c,i)=>Array<number>(c.quantity).fill(i))
function hands(h:number) {
  const results:number[][]=[]
  function visit(start:number,picked:number[]) {
    if(picked.length===h){results.push(deck.cards.map((_,i)=>picked.filter(x=>x===i).length));return}
    for(let i=start;i<physical.length;i++)visit(i+1,[...picked,physical[i]])
  }
  visit(0,[]);return results
}
describe('exact hand distributions',()=>{
  it('matches independent physical-card enumeration for seven scores and all hand sizes',()=>{
    for(let h=0;h<=6;h++) for(const score of [starterNames,starterCopies,duplicateCopies,brickCopies,nonEngineCopies,utilityUnits,brickUnits] satisfies Score[]) {
      const samples=hands(h).map(hand=>hand.reduce((s,k,i)=>s+(k?score(deck.cards[i],k)!:0),0))
      const actual=scoreDistribution(deck,h,score).probabilities!
      expect(actual.reduce((a,b)=>a+b,0)).toBeCloseTo(1,12)
      expect(actual.length).toBe(Math.max(...samples)+1)
      actual.forEach((p,i)=>expect(p).toBeCloseTo(samples.filter(s=>s===i).length/samples.length,12))
    }
  })
  it('counts overlapping starter and non-engine classifications jointly',()=>{
    for(let h=0;h<=6;h++)for(let a=0;a<=h;a++)for(let b=0;b<=h;b++) {
      const samples=hands(h)
      const good=samples.filter(k=>Number(k[0]>0)+Number(k[1]>0)>=a && k[0]+k[2]>=b)
      expect(balancedHand(deck,h,a,b).value).toBeCloseTo(good.length/samples.length,12)
    }
  })
  it('matches aggregate engine utility and brick means on 40 cards',()=>{
    const d=createDemoDeck()
    for(const h of [5,6]) {
      const a=analyzeDeck(d,h)
      const mean=(s:Score)=>scoreDistribution(d,h,s,0.5).probabilities!.reduce((v,p,i)=>v+i*p/2,0)
      expect(mean(utilityUnits)).toBeCloseTo(a.totalUtility.value!,12)
      expect(mean(brickUnits)).toBeCloseTo(a.expectedBrickBurden.value!,12)
      expect(tail(scoreDistribution(d,h,starterNames),1)).toBeCloseTo(a.independentStarterAccess.value!,12)
    }
  })
  it('keeps unknown relevant metadata unknown and ignores zero-copy candidates',()=>{
    const d={...deck,cards:[...deck.cards,createCard('unknown',0)]}
    expect(scoreDistribution(d,5,starterNames).missing).toEqual([])
    d.cards[3].quantity=1
    expect(scoreDistribution(d,5,starterNames).probabilities).toBeNull()
    expect(balancedHand(d,5,1,1).value).toBeNull()
    expect(balancedHand(d,5,0,0).value).toBe(1)
    expect(scoreDistribution(d,5,duplicateCopies).probabilities).not.toBeNull()
  })
})
