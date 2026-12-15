import type { Deck } from '../model/deck'
import { valuesFor } from './search'
import type { MetricKey } from './search'

/** One-card first-copy weight sweep, holding ratios fixed. No strategic claims or re-optimization. */
export function weightSensitivity(source:Deck,proposal:Deck,hand:5|6,name:string,metric:MetricKey){
  const a=source.cards.find(c=>c.name===name),b=proposal.cards.find(c=>c.name===name)
  if(!a||!b||a.firstCopyUtility===null||a.additionalCopyUtility===null||b.firstCopyUtility===null||b.additionalCopyUtility===null)throw new Error('Select a card with known weights in both builds')
  const apply=(d:Deck,w:number):Deck=>({...d,cards:d.cards.map(c=>c.name===name?{...c,firstCopyUtility:w,additionalCopyUtility:Math.min(w,c.additionalCopyUtility!)}:c)})
  return Array.from({length:11},(_,i)=>{const weight=i/2,base=valuesFor(apply(source,weight),hand)[metric],next=valuesFor(apply(proposal,weight),hand)[metric];return {weight,base,next,delta:base===null||next===null?null:next-base}})
}
