export interface RouteCondition { card: string; minHand: number; maxHand: number; minDeck: number }
export interface StarterRoute { name: string; conditions: RouteCondition[] }
export interface MatchupWeight { card: string; first: number; extra: number }
export interface MatchupProfile { name: string; weights: MatchupWeight[] }
export interface GroupedStarter { name: string; slots: string[][] }
export interface Strategy { routes: StarterRoute[]; profiles: MatchupProfile[]; groupedStarters?: GroupedStarter[] }
export const emptyStrategy = (): Strategy => ({routes:[],profiles:[]})
export const cardKey = (name:string) => name.trim().toLowerCase()
const record = (v:unknown):v is Record<string,unknown> => typeof v==='object'&&v!==null&&!Array.isArray(v)
const name = (v:unknown):v is string => typeof v==='string'&&v.trim().length>0
const count = (v:unknown):v is number => typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=3
const weight = (v:unknown):v is number => typeof v==='number'&&v>=0&&v<=5&&Number.isInteger(v*2)
export function validateStrategy(v:unknown):string[] {
  if(!record(v))return ['Strategy must be an object']
  const errors:string[]=[]
  if(!Array.isArray(v.routes)||v.routes.length>8)errors.push('Use at most eight starter routes')
  else {
    const names=new Set<string>()
    for(const r of v.routes){
      if(!record(r)||!name(r.name)||!Array.isArray(r.conditions)||r.conditions.length<1||r.conditions.length>12){errors.push('Each route needs a name and 1–12 conditions');continue}
      if(names.has(cardKey(r.name)))errors.push('Duplicate route name');names.add(cardKey(r.name))
      const cards=new Set<string>()
      for(const c of r.conditions){
        if(!record(c)||!name(c.card)||!count(c.minHand)||!count(c.maxHand)||!count(c.minDeck)||c.minHand>c.maxHand){errors.push('Invalid route condition');continue}
        if(cards.has(cardKey(c.card)))errors.push('Duplicate card in a route');cards.add(cardKey(c.card))
        if(c.minHand===0&&c.maxHand===3&&c.minDeck===0)errors.push('Route conditions must impose a requirement')
      }
    }
  }
  if(!Array.isArray(v.profiles)||v.profiles.length>30)errors.push('Use at most 30 matchup profiles')
  else {
    const names=new Set<string>()
    for(const p of v.profiles){
      if(!record(p)||!name(p.name)||!Array.isArray(p.weights)||p.weights.length>120){errors.push('Invalid matchup profile');continue}
      if(names.has(cardKey(p.name)))errors.push('Duplicate matchup profile name');names.add(cardKey(p.name))
      const cards=new Set<string>()
      for(const w of p.weights){
        if(!record(w)||!name(w.card)||!weight(w.first)||!weight(w.extra)||w.extra>w.first){errors.push('Invalid matchup weight');continue}
        if(cards.has(cardKey(w.card)))errors.push('Duplicate matchup card');cards.add(cardKey(w.card))
      }
    }
  }
  if(v.groupedStarters!==undefined){
    if(!Array.isArray(v.groupedStarters)||v.groupedStarters.length>6)errors.push('Use at most six grouped starters')
    else {const names=new Set<string>();for(const r of v.groupedStarters){if(!record(r)||!name(r.name)||!Array.isArray(r.slots)||r.slots.length<1||r.slots.length>4||r.slots.some(s=>!Array.isArray(s)||s.length<1||s.length>60||!s.every(name)||new Set(s.map(cardKey)).size!==s.length)){errors.push('Invalid grouped starter');continue}if(names.has(cardKey(r.name)))errors.push('Duplicate grouped starter name');names.add(cardKey(r.name))}}
  }
  return errors
}
