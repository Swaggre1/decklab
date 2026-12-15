import { deckSize, validateDeck } from '../model/deck'
import type { Deck } from '../model/deck'
import { combinations } from '../math/probability'
import { analyzeDeck } from '../math/analysis'
import { cardKey, validateStrategy } from './model'
import type { StarterRoute, MatchupProfile } from './model'

/** Each bit represents a route whose requirements are still satisfied. */
export function routeAccess(deck:Deck,h:number,routes:StarterRoute[],includeIndependent=false){
  const errors=[...validateDeck(deck),...validateStrategy({routes,profiles:[]})]
  const n=deckSize(deck)
  if(errors.length)throw new Error(errors.join('; '))
  if(!Number.isInteger(h)||h<0||h>6||h>n||n>60)throw new Error('Invalid hand or deck size')
  const independentBit=1<<routes.length
  const width=1<<(routes.length+Number(includeIndependent))
  const map=new Map(deck.cards.map(c=>[cardKey(c.name),c]))
  const relevant=new Set(routes.flatMap(r=>r.conditions.map(c=>cardKey(c.card))))
  // Include absent names at zero copies. An absent target cannot satisfy a positive requirement.
  for(const k of map.keys())relevant.add(k)
  const conditions=routes.map(r=>new Map(r.conditions.map(c=>[cardKey(c.card),c])))
  let dp=Array.from({length:h+1},()=>Array<number>(width).fill(0))
  dp[0][(1<<routes.length)-1]=1
  for(const k of relevant){
    const card=map.get(k),q=card?.quantity??0
    const masks=Array.from({length:Math.min(q,h)+1},(_,drawn)=>{
      let mask=0
      conditions.forEach((r,i)=>{const c=r.get(k);if(!c||(drawn>=c.minHand&&drawn<=c.maxHand&&q-drawn>=c.minDeck))mask|=1<<i})
      return mask
    })
    const next=dp.map(row=>row.map(()=>0))
    for(let j=0;j<=h;j++)for(let m=0;m<width;m++){
      const ways=dp[j][m];if(!ways)continue
      for(let d=0;d<masks.length&&j+d<=h;d++){
        let mask=m&masks[d]
        if(includeIndependent&&((m&independentBit)!==0||(d>0&&card?.roles?.includes('independent-starter'))))mask|=independentBit
        next[j+d][mask]+=ways*Number(combinations(q,d))
      }
    }
    dp=next
  }
  const denominator=Number(combinations(n,h))
  const counts=dp[h],routeMask=(1<<routes.length)-1
  const sum=(predicate:(m:number)=>boolean)=>counts.reduce((s,c,m)=>s+(predicate(m)?c:0),0)/denominator
  const missing=includeIndependent?deck.cards.filter(c=>c.quantity>0&&c.roles===null).map(c=>c.name):[]
  return {individual:routes.map((_,i)=>sum(m=>(m&(1<<i))!==0)),any:sum(m=>(m&routeMask)!==0),combined:includeIndependent&&!missing.length?sum(m=>m!==0):null,missing,absent:[...relevant].filter(k=>!map.has(k))}
}
/** A preview never overwrites original assignments. Unknown categories remain unknown. */
export function profileDeck(deck:Deck,profile:MatchupProfile):Deck{
  const errors=validateStrategy({routes:[],profiles:[profile]});if(errors.length)throw new Error(errors.join('; '))
  const weights=new Map(profile.weights.map(w=>[cardKey(w.card),w]))
  return {...deck,cards:deck.cards.map(c=>{const w=weights.get(cardKey(c.name));return w?{...c,firstCopyUtility:w.first,additionalCopyUtility:w.extra,reviewStatus:'provisional',reasoning:[c.reasoning,`Weight override: ${profile.name}`].filter(Boolean).join('\n')}:c})}
}
export function compareProfile(deck:Deck,h:number,profile:MatchupProfile){return {base:analyzeDeck(deck,h),adjusted:analyzeDeck(profileDeck(deck,profile),h)}}
