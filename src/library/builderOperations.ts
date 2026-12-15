import { deckSize, validateDeck } from '../model/deck'
import type { Deck, CardAssignment } from '../model/deck'

/** Physical copies have distinct IDs even when names match. */
export interface PhysicalCard { id: string; name: string; assignment: CardAssignment }
export function physicalDeck(deck: Deck): PhysicalCard[] {
  const errors=validateDeck(deck)
  if(errors.length) throw new Error(errors.join('; '))
  return deck.cards.flatMap((c,i)=>Array.from({length:c.quantity},(_,j)=>({id:`${i}:${j}`,name:c.name,assignment:c})))
}
/** Keep specified physical copies in their slots, and sample remaining slots uniformly from the rest. */
export function sampleHand(pool: readonly PhysicalCard[], size: number, previous: readonly PhysicalCard[]=[], locks: readonly number[]=[], rng: ()=>number=Math.random): PhysicalCard[] {
  if(!Number.isInteger(size)||size<0||size>pool.length) throw new Error('Not enough cards to draw this hand.')
  if(new Set(pool.map(c=>c.id)).size!==pool.length)throw new Error('Duplicate physical card ID')
  if(new Set(locks).size!==locks.length||locks.some(i=>!Number.isInteger(i)||i<0||i>=size||!previous[i])) throw new Error('Invalid locked slot')
  const keep=new Map(locks.map(i=>[i, pool.find(c=>c.id===previous[i].id)]))
  const ids=new Set([...keep.values()].map(c=>c?.id))
  if(ids.has(undefined)||ids.size!==locks.length)throw new Error('Invalid locked physical copies')
  const remaining=pool.filter(c=>!ids.has(c.id))
  return Array.from({length:size},(_,i)=>{
    const fixed=keep.get(i);if(fixed)return fixed
    const r=rng();if(!Number.isFinite(r)||r<0||r>=1)throw new Error('Invalid random source')
    return remaining.splice(Math.floor(r*remaining.length),1)[0]
  })
}
export function auditHand(deck:Deck, cards:readonly PhysicalCard[]) {
  const pool=physicalDeck(deck), byId=new Map(pool.map(c=>[c.id,c]))
  if(new Set(cards.map(c=>c.id)).size!==cards.length||cards.some(c=>!byId.has(c.id)))throw new Error('Hand contains invalid physical copies')
  const actual=cards.map(c=>byId.get(c.id)!)
  const drawn=new Map<string,number>()
  let engine=0,nonEngine=0,brick=0,turnZero=0
  let missingEngine=false,missingNonEngine=false,missingBrick=false,missingTiming=false
  const seen=new Map<string,number>()
  for(const [i,c] of actual.entries()){
    const a=c.assignment,n=seen.get(a.name)??0
    seen.set(a.name,n+1);drawn.set(a.name,n+1)
    const u=n===0?a.firstCopyUtility:a.additionalCopyUtility
    if(a.utilityCategory===null&&u!==0){missingEngine=true;missingNonEngine=true}
    if(a.utilityCategory==='engine'){if(u===null)missingEngine=true;else engine+=u}
    if(a.utilityCategory==='non-engine'){if(u===null)missingNonEngine=true;else nonEngine+=u}
    if(a.brickSeverity===null)missingBrick=true;else brick+=a.brickSeverity
    if(i<5&&u!==0&&a.utilityCategory!=='engine'&&a.activationTiming!=='own-turn'){
      if(a.utilityCategory===null||a.activationTiming===null||u===null)missingTiming=true
      else turnZero+=u
    }
  }
  const role=(r:'independent-starter'|'hand-trap'|'board-breaker')=>actual.some(c=>c.assignment.roles?.includes(r))?true:actual.some(c=>c.assignment.roles===null)?null:false
  const failed=deck.cards.filter(c=>c.requiredInDeck!==null&&c.quantity-(drawn.get(c.name)??0)<c.requiredInDeck).map(c=>c.name)
  return {starters:role('independent-starter'),handTraps:role('hand-trap'),breakers:role('board-breaker'),duplicates:actual.length-drawn.size,engine:missingEngine?null:engine,nonEngine:missingNonEngine?null:nonEngine,brick:missingBrick?null:brick,turnZero:missingTiming?null:turnZero,failedGarnets:failed,unknownGarnets:deck.cards.filter(c=>c.quantity>0&&c.requiredInDeck===null).map(c=>c.name)}
}
export function deckChanges(before:Deck,after:Deck){
  const output:{zone:'Main'|'Extra';name:string;before:number;after:number;delta:number}[]=[]
  for(const zone of ['Main','Extra'] as const){
    const a=zone==='Main'?before.cards:before.extraDeck??[],b=zone==='Main'?after.cards:after.extraDeck??[]
    const key=(name:string)=>name.trim().toLowerCase()
    const am=new Map(a.map(c=>[key(c.name),c])),bm=new Map(b.map(c=>[key(c.name),c]))
    for(const k of new Set([...am.keys(),...bm.keys()])){
      const x=am.get(k),y=bm.get(k),p=x?.quantity??0,q=y?.quantity??0
      if(p!==q)output.push({zone,name:y?.name??x!.name,before:p,after:q,delta:q-p})
    }
  }
  return output.sort((a,b)=>a.zone.localeCompare(b.zone)||a.name.localeCompare(b.name))
}
export function canAnalyze(deck:Deck,hand:5|6){const size=deckSize(deck);return size>=hand&&size<=60&&!validateDeck(deck).length}
