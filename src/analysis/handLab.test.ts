import {describe,it,expect} from 'vitest'
import {createCard,createDeck,validateDeck} from '../model/deck'
import {assignBulk,toggleBulkRole,groupedAccess,saveGroupedRule,handRoutes,inspectHand,weightedPreview,recognizeStaples,randomHand} from './handLab'
import {applyRoles,saveRoles} from './roleProfile'
const base={...createDeck(),cards:[createCard('A',2),createCard('B',2),createCard('C',1),createCard('D',3)]}
const d=saveGroupedRule(saveGroupedRule(assignBulk(base,['C'],{},'independent-starter'),{name:'AB',slots:[['A','B'],['B']]}),{name:'AA',slots:[['A'],['A']]})
describe('Visual lab rules',()=>{
 it('matches independent brute force union with overlap',()=>{const pool=['A','A','B','B','C','D','D','D'];let total=0,any=0,ab=0,aa=0;for(let i=0;i<8;i++)for(let j=i+1;j<8;j++)for(let k=j+1;k<8;k++){const h=[pool[i],pool[j],pool[k]];const hasAB=h.some((x,i)=>['A','B'].includes(x)&&h.some((y,j)=>y==='B'&&i!==j));const hasAA=h.filter(n=>n==='A').length>=2;total++;if(hasAB)ab++;if(hasAA)aa++;if(hasAB||hasAA||h.includes('C'))any++}const p=groupedAccess(d,3);if(!p||p.limited)throw Error('Missing result');expect(p.any).toBeCloseTo(any/total,12);expect(p.routes.find(r=>r.name==='AB')?.p).toBeCloseTo(ab/total,12);expect(p.routes.find(r=>r.name==='AA')?.p).toBeCloseTo(aa/total,12)})
 it('requires distinct physical cards',()=>{expect(handRoutes(d,['B'])).toEqual([]);expect(handRoutes(d,['B','B'])).toEqual(['AB']);expect(handRoutes(d,['A','A'])).toEqual(['AA'])})
 it('supports four slots and alternative matching',()=>{const x=saveGroupedRule(base,{name:'four',slots:[['A','B'],['A'],['C'],['D']]});expect(handRoutes(x,['A','B','C','D'])).toEqual(['four']);expect(handRoutes(x,['B','B','C','D'])).toEqual([]);expect(validateDeck(x)).toEqual([])})
 it('weights duplicates and brick burdens',()=>{const x=assignBulk(base,['A'],{firstCopyUtility:5,additionalCopyUtility:1,brickSeverity:2,utilityCategory:'engine'},'independent-starter');const h=inspectHand(x,['A','A','B']);expect(h.utility).toBe(6);expect(h.brick).toBe(4);expect(h.unknown).toBe(1);const w=weightedPreview(x,3)!;expect(w.brick).toBeCloseTo(1.5,12);expect(w.utilityCoverage).toBe(2);expect(x.cards[1]).toEqual(base.cards[1])})
 it('does not mutate original or overwrite reviewed roles',()=>{const x={...base,cards:[createCard('Ash Blossom & Joyous Spring',2),{...createCard('Droll & Lock Bird',2),roles:[]}]};const y=recognizeStaples(x);expect(y.cards[0].roles).toEqual(['hand-trap']);expect(y.cards[1].roles).toEqual([]);expect(x.cards[0].roles).toBeNull()})
 it('reuses weights and grouped rules in archetype profiles',()=>{const store=new Map<string,string>();const storage={getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>{store.set(k,v)}};const x=assignBulk(d,['A'],{firstCopyUtility:5,additionalCopyUtility:1,brickSeverity:2,utilityCategory:'engine'},'extender');saveRoles(storage,'Test',x);const next=applyRoles(storage,'Test',base);expect(next.cards[0].firstCopyUtility).toBe(5);expect(next.cards[0].roles).toEqual(['extender']);expect(next.strategy?.groupedStarters).toEqual(d.strategy?.groupedStarters);expect(validateDeck(next)).toEqual([])})
 it('draws without replacement',()=>{const h=randomHand(base,6,()=>0);expect(h).toEqual(['A','A','B','B','C','D'])})
 it('rejects invalid grouped rule data',()=>{expect(validateDeck({...d,strategy:{...d.strategy,groupedStarters:[{name:'x',slots:[['A','a']]}]}}).length).toBeGreaterThan(0)})
})

describe('draft safety',()=>{
 it('does not crash on invalid weights in a draft',()=>{const bad={...base,cards:[{...createCard('A',3),firstCopyUtility:1,additionalCopyUtility:5,utilityCategory:'engine' as const},...base.cards.slice(1)]};expect(weightedPreview(bad,5)).toBeNull();expect(groupedAccess(bad,5)).toBeNull()})
})

it('toggles a shared role without clearing other assignments',()=>{const x=assignBulk(base,['A'],{},'extender');const y=toggleBulkRole(x,['A','B'],'independent-starter',{utilityCategory:'engine'});expect(y.cards[0].roles).toEqual(['extender','independent-starter']);expect(y.cards[1].roles).toEqual(['independent-starter']);const z=toggleBulkRole(y,['A','B'],'independent-starter');expect(z.cards[0].roles).toEqual(['extender']);expect(z.cards[1].roles).toEqual([]);expect(x.cards[0].roles).toEqual(['extender'])})
