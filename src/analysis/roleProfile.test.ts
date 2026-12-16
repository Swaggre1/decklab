import {describe,it,expect} from 'vitest'
import {createDeck,createCard} from '../model/deck'
import type {CardRole} from '../model/deck'
import {openingProfile,roleMap,saveRoles,applyRoles} from './roleProfile'
const card=(name:string,q:number,roles:CardRole[]|null)=>({...createCard(name,q),roles})
const deck={...createDeck(),cards:[card('S',2,['independent-starter']),card('E',2,['extender']),card('D',1,['independent-starter','extender']),card('O',3,[])]}
describe('Distinct physical starter/extender roles',()=>{
 it('does not count a single dual role card as a pair',()=>{const d={...createDeck(),cards:[card('D',1,['independent-starter','extender'])]};expect(openingProfile(d,1)?.pair).toBe(0);expect(openingProfile(d,1)?.outcomes[4]).toBe(1)})
 it('matches brute force physical hands including dual-role copies',()=>{const pool=['S','S','E','E','D','O','O','O'];let total=0,pair=0,two=0,starter=0;for(let i=0;i<8;i++)for(let j=i+1;j<8;j++)for(let k=j+1;k<8;k++){const h=[pool[i],pool[j],pool[k]];const a=h.map((v,i)=>v==='S'||v==='D'?i:-1).filter(i=>i>=0),b=h.map((v,i)=>v==='E'||v==='D'?i:-1).filter(i=>i>=0);total++;if(a.length)starter++;if(a.some(i=>b.some(j=>j!==i)))pair++;if(a.some(i=>b.filter(j=>j!==i).length>=2))two++}const p=openingProfile(deck,3)!;expect(p.pair).toBeCloseTo(pair/total,12);expect(p.twoExtenders).toBeCloseTo(two/total,12);expect(p.conditional).toBeCloseTo(pair/starter,12);expect(p.outcomes.reduce((a,b)=>a+b,0)).toBeCloseTo(1,12)})
 it('preserves unknown roles and explicit empty roles',()=>{const d={...deck,cards:[card('X',2,null),card('O',3,[])]};expect(openingProfile(d,5)?.unknown).toBe(2);expect(openingProfile(d,5)?.tagged).toBe(3)})
 it('uses current tags for a like-for-like baseline',()=>{const d={...deck,cards:[card('S',2,[])]};expect(roleMap(d,deck).get('s')).toEqual([])})
 it('reuses only missing roles in the selected archetype',()=>{let value:string|null=null;const storage={getItem:()=>value,setItem:(_k:string,v:string)=>{value=v}};saveRoles(storage,'Unchained',deck);const next={...deck,cards:[card('S',1,null),card('E',1,[])]};expect(applyRoles(storage,'Unchained',next).cards[0].roles).toEqual(['independent-starter']);expect(applyRoles(storage,'Unchained',next).cards[1].roles).toEqual([]);expect(applyRoles(storage,'Other',next)).toEqual(next)})
})

describe('profile regressions',()=>{
 it('clearing a current role to unknown does not inherit an obsolete baseline tag',()=>{const current={...deck,cards:[card('S',2,null)]};expect(roleMap(current,deck).has('s')).toBe(false)})
 it('saving a partially unassigned list preserves previous known profile weights and roles',()=>{const store=new Map<string,string>();const storage={getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>{store.set(k,v)}};const weighted={...deck,cards:[{...card('S',2,['independent-starter']),firstCopyUtility:5,additionalCopyUtility:1,utilityCategory:'engine' as const}]};saveRoles(storage,'Test',weighted);saveRoles(storage,'Test',{...deck,cards:[card('S',1,null)]});const next=applyRoles(storage,'Test',{...deck,cards:[card('S',1,null)]});expect(next.cards[0].roles).toEqual(['independent-starter']);expect(next.cards[0].firstCopyUtility).toBe(5);expect(next.cards[0].additionalCopyUtility).toBe(1)})
})
