import { analyzeDeck } from '../math/analysis'
import { deckSize, validateDeck } from '../model/deck'
import type { Deck } from '../model/deck'

export const METRICS = [
  { key:'turnZeroNonEngineUtility', label:'Turn-zero non-engine utility', percent:false, minimize:false },
  { key:'nonEngineUtility', label:'Non-engine utility', percent:false, minimize:false },
  { key:'engineUtility', label:'Engine utility', percent:false, minimize:false },
  { key:'independentStarterAccess', label:'Independent starter access', percent:true, minimize:false },
  { key:'combinedGarnetAvailability', label:'Combined garnet reliability', percent:true, minimize:false },
  { key:'handTrapAccess', label:'Hand trap access', percent:true, minimize:false },
  { key:'boardBreakerAccess', label:'Board breaker access', percent:true, minimize:false },
  { key:'expectedBrickBurden', label:'Expected brick burden', percent:false, minimize:true },
  { key:'slotUtilityEfficiency', label:'Slot utility efficiency', percent:true, minimize:false },
  { key:'totalUtility', label:'Total utility', percent:false, minimize:false },
] as const
export type MetricKey = typeof METRICS[number]['key']
export type Values = Record<MetricKey, number|null>
export type Requirement = { key:MetricKey; threshold:number; direction:'at-least'|'at-most' }
export type SearchOptions = { adjustable:string[]; minSize:number; maxSize:number; objective:MetricKey; requirements:Requirement[]; secondary?:MetricKey }
export type Candidate = { deck:Deck; values:Values; changes:number; violations:string[] }
export type SearchResult = { best:Candidate|null; total:number; evaluated:number; feasible:number; unknown:number; optimal:boolean; analyzed:number; pruned:number; frontier:Candidate[]; frontierCount:number; frontierUnknown:number }
export const MAX_CONFIGURATIONS=65536
const EPS=1e-12
export function valuesFor(deck:Deck,hand:5|6):Values {
  const a=analyzeDeck(deck,hand)
  return Object.fromEntries(METRICS.map(m=>[m.key,a[m.key].value])) as Values
}
export function structuralViolations(deck:Deck,minSize:number,maxSize:number):string[] {
  const errors:string[]=[]
  const n=deckSize(deck)
  if(n<minSize||n>maxSize) errors.push(`Deck size ${n} outside ${minSize}–${maxSize}`)
  for(const c of deck.cards){
    if(c.quantity>0 && deck.extraDeck?.some(extra=>extra.name.trim().toLowerCase()===c.name.trim().toLowerCase())) errors.push(`${c.name}: also present in Extra Deck`)
    if(c.quantity<c.minCopies||c.quantity>c.maxCopies) errors.push(`${c.name}: outside copy bounds`)
    if(c.requiredInDeck!==null&&c.quantity<c.requiredInDeck) errors.push(`${c.name}: fewer copies than required in deck`)
  }
  for(const g of deck.groupConstraints){
    const cards=deck.cards.filter(c=>c.engineGroup===g.group&&c.quantity>0)
    if(cards.reduce((s,c)=>s+c.quantity,0)<g.minCopies) errors.push(`${g.group}: minimum copies not met`)
    if(cards.length<g.minDistinctNames) errors.push(`${g.group}: minimum names not met`)
  }
  return errors
}
export function metricViolations(values:Values,requirements:Requirement[]):string[]{
  return requirements.flatMap(r=>{
    const v=values[r.key]
    return v===null?[`${r.key}: missing metadata`]: (r.direction==='at-least'?v+EPS<r.threshold:v-EPS>r.threshold)?[`${r.key}: threshold not met`]:[]
  })
}
export function configurationCount(deck:Deck,adjustable:string[]):number {
  const names=new Set(adjustable)
  return deck.cards.reduce((n,c)=>names.has(c.name)?n*(c.maxCopies-c.minCopies+1):n,1)
}
function checked(deck:Deck,hand:5|6){
  const errors=validateDeck(deck)
  if(errors.length)throw new Error(errors.join('; '))
  if(hand!==5&&hand!==6)throw new Error('Invalid hand size')
}
export function ratioSweep(deck:Deck,hand:5|6,name:string,replaceName?:string):{quantity:number;size:number;candidate:Candidate|null;violations:string[]}[]{
  checked(deck,hand)
  const card=deck.cards.find(c=>c.name===name), replacement=deck.cards.find(c=>c.name===replaceName)
  if(!card|| (replaceName!==undefined&&(!replacement||replaceName===name)))throw new Error('Select different valid card names')
  return [0,1,2,3].map(quantity=>{
    const delta=quantity-card.quantity
    const next={...deck,cards:deck.cards.map(c=>c.name===name?{...c,quantity}:c.name===replaceName?{...c,quantity:c.quantity-delta}:c)}
    const size=deckSize(next)
    const violations=structuralViolations(next,40,60)
    if(validateDeck(next).length||size<hand||size>60) return {quantity,size,candidate:null,violations:[...violations,'Cannot calculate invalid quantities or unsupported deck size']}
    return {quantity,size,candidate:{deck:next,values:valuesFor(next,hand),changes:Math.abs(delta)*(replacement?2:1),violations},violations}
  })
}
/** Exhaustive search over explicit variable names. No candidate outside the declared bounds is evaluated. */
export function searchDeck(deck:Deck,hand:5|6,options:SearchOptions,progress?:(done:number,total:number)=>void):SearchResult {
  checked(deck,hand)
  const {adjustable,minSize,maxSize,objective,requirements,secondary}=options
  if(secondary!==undefined&&(secondary===objective||!METRICS.some(m=>m.key===secondary)))throw new Error('Choose a different valid trade-off metric')
  const m=METRICS.find(m=>m.key===objective)
  if(!m||!Number.isInteger(minSize)||!Number.isInteger(maxSize)||minSize<40||maxSize>60||minSize>maxSize)throw new Error('Invalid objective or deck size bounds')
  if(new Set(adjustable).size!==adjustable.length||adjustable.some(n=>!deck.cards.some(c=>c.name===n)))throw new Error('Unknown or duplicate adjustable card')
  for(const r of requirements) if(!METRICS.some(m=>m.key===r.key)||!Number.isFinite(r.threshold)||r.threshold<0||!['at-least','at-most'].includes(r.direction))throw new Error('Invalid metric requirement')
  const total=configurationCount(deck,adjustable)
  if(total>MAX_CONFIGURATIONS)throw new Error(`Search space ${total} exceeds ${MAX_CONFIGURATIONS}; lock more names or narrow bounds`)
  const result:SearchResult={best:null,total,evaluated:0,feasible:0,unknown:0,optimal:false,analyzed:0,pruned:0,frontier:[],frontierCount:0,frontierUnknown:0}
  const variables=deck.cards.map((c,i)=>({c,i})).filter(({c})=>adjustable.includes(c.name))
  const quantities=deck.cards.map(c=>c.quantity)
  const suffixMin=Array<number>(variables.length+1).fill(0),suffixMax=[...suffixMin],suffixCount=Array<number>(variables.length+1).fill(1)
  for(let i=variables.length-1;i>=0;i--){const {c}=variables[i];suffixMin[i]=suffixMin[i+1]+c.minCopies;suffixMax[i]=suffixMax[i+1]+c.maxCopies;suffixCount[i]=suffixCount[i+1]*(c.maxCopies-c.minCopies+1)}
  const fixedSize=deck.cards.filter(c=>!adjustable.includes(c.name)).reduce((s,c)=>s+c.quantity,0)
  const secondaryMetric=METRICS.find(m=>m.key===secondary)
  type Point={quantities:number[];values:Values;changes:number;x:number;y:number}
  const points=new Map<number,Point>()
  function advance(count:number){const previous=result.evaluated;result.evaluated+=count;if(Math.floor(previous/256)!==Math.floor(result.evaluated/256))progress?.(result.evaluated,total)}
  function visit(depth:number,size:number){
    if(size+suffixMin[depth]>maxSize||size+suffixMax[depth]<minSize){result.pruned+=suffixCount[depth];advance(suffixCount[depth]);return}
    if(depth<variables.length){const {c,i}=variables[depth];for(let q=c.minCopies;q<=c.maxCopies;q++){quantities[i]=q;visit(depth+1,size+q)};return}
    advance(1)
    const candidate:Deck={...deck,cards:deck.cards.map((c,i)=>({...c,quantity:quantities[i]}))}
    if(structuralViolations(candidate,minSize,maxSize).length)return
    result.analyzed++
    const values=valuesFor(candidate,hand)
    const v=values[objective]
    if(v===null||requirements.some(r=>values[r.key]===null)){result.unknown++;return}
    if(metricViolations(values,requirements).length)return
    result.feasible++
    const changes=quantities.reduce((s,q,i)=>s+Math.abs(q-deck.cards[i].quantity),0)
    if(secondary&&secondaryMetric){
      const sv=values[secondary]
      if(sv===null)result.frontierUnknown++
      else {const x=m!.minimize?-v:v,y=secondaryMetric.minimize?-sv:sv,oldPoint=points.get(x)
        if(!oldPoint||y>oldPoint.y||(y===oldPoint.y&&changes<oldPoint.changes))points.set(x,{quantities:[...quantities],values,changes,x,y})}
    }
    const old=result.best
    const oldV=old?.values[objective]
    if(!old||oldV==null||(m!.minimize?v<oldV:v>oldV)||(v===oldV&&changes<old.changes))result.best={deck:candidate,values,changes,violations:[]}
  }
  visit(0,fixedSize)
  // Sort by best primary value; retain only points that improve the secondary value.
  // Equal metric coordinates are represented by the configuration with fewest changes.
  let bestY=-Infinity
  const frontier=[...points.values()].sort((a,b)=>b.x-a.x).filter(p=>{if(p.y<=bestY)return false;bestY=p.y;return true})
  result.frontierCount=frontier.length
  // Bound the UI payload, while still computing the complete frontier count.
  const displayed=frontier.length<=60?frontier:Array.from({length:60},(_,i)=>frontier[Math.round(i*(frontier.length-1)/59)])
  result.frontier=displayed.map(p=>({deck:{...deck,cards:deck.cards.map((c,i)=>({...c,quantity:p.quantities[i]}))},values:p.values,changes:p.changes,violations:[]}))
  progress?.(total,total)
  // An unknown candidate might beat the best known candidate; don't claim proof in that case.
  result.optimal=result.unknown===0
  return result
}
