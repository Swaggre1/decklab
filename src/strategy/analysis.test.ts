import { describe, it, expect } from 'vitest'
import { createCard, createDeck, validateDeck, parseDeck } from '../model/deck'
import { createDemoDeck } from '../workspace/demo'
import { routeAccess, profileDeck, compareProfile } from './analysis'
import type { StarterRoute } from './model'
const deck={...createDeck(),cards:[{...createCard('A',2),roles:['independent-starter'] as const}, {...createCard('B',2),roles:[]},{...createCard('C',1),roles:[]},{...createCard('D',3),roles:[]}].map(c=>({...c,roles:[...c.roles]}))}
const routes:StarterRoute[]=[{name:'AB',conditions:[{card:'A',minHand:1,maxHand:3,minDeck:0},{card:'B',minHand:1,maxHand:3,minDeck:0}]},{name:'B and target',conditions:[{card:'B',minHand:1,maxHand:3,minDeck:0},{card:'C',minHand:0,maxHand:0,minDeck:1}]}]
describe('strategic route and matchup modeling',()=>{
  it('matches independent physical-card enumeration for overlapping routes and combined access',()=>{
    const cards=deck.cards.flatMap(c=>Array<string>(c.quantity).fill(c.name))
    for(let h=0;h<=6;h++){
      const totals=[0,0,0,0,0];const visit=(start:number,chosen:string[])=>{if(chosen.length===h){const a=chosen.includes('A'),b=chosen.includes('B'),c=chosen.includes('C'),r1=a&&b,r2=b&&!c;totals[0]++;totals[1]+=Number(r1);totals[2]+=Number(r2);totals[3]+=Number(r1||r2);totals[4]+=Number(a||r1||r2);return}for(let i=start;i<cards.length;i++)visit(i+1,[...chosen,cards[i]])};visit(0,[])
      const result=routeAccess(deck,h,routes,true);expect(result.individual[0]).toBeCloseTo(totals[1]/totals[0],12);expect(result.individual[1]).toBeCloseTo(totals[2]/totals[0],12);expect(result.any).toBeCloseTo(totals[3]/totals[0],12);expect(result.combined).toBeCloseTo(totals[4]/totals[0],12)
    }
  })
  it('counts absent positive requirements as impossible',()=>{const r=routeAccess(deck,5,[{name:'Missing',conditions:[{card:'Z',minHand:0,maxHand:3,minDeck:1}]}]);expect(r.any).toBe(0);expect(r.absent).toEqual(['z'])})
  it('handles repeated copy requirements and remaining-deck requirements together',()=>{const r=routeAccess(deck,2,[{name:'Two copies',conditions:[{card:'A',minHand:1,maxHand:3,minDeck:1}]}]);expect(r.any).toBeCloseTo(12/28,12)})
  it('does not treat missing roles as no independent starter',()=>{const d={...deck,cards:[...deck.cards,createCard('Unknown')]};const r=routeAccess(d,5,routes,true);expect(r.combined).toBeNull();expect(r.missing).toEqual(['Unknown']);expect(r.any).toBeGreaterThan(0)})
  it('rejects malformed and duplicate rules',()=>{expect(validateDeck({...deck,strategy:{routes:[routes[0],routes[0]],profiles:[]}})).toContain('Duplicate route name');expect(()=>routeAccess(deck,5,[{name:'Invalid',conditions:[{card:'A',minHand:3,maxHand:0,minDeck:0}]}])).toThrow()})
  it('preserves strategy in annotated data and accepts old decks',()=>{const d={...deck,strategy:{routes,profiles:[]}};expect(parseDeck(JSON.stringify(d))).toEqual(d);expect(validateDeck(deck)).toEqual([])})
  it('changes matchup weights without mutating the base deck or other assignments',()=>{const d=createDemoDeck();const p={name:'Example',weights:[{card:'Disruption 1',first:1,extra:0}]};const adjusted=profileDeck(d,p);expect(d.cards.find(c=>c.name==='Disruption 1')?.firstCopyUtility).toBe(4);expect(adjusted.cards.find(c=>c.name==='Disruption 1')?.firstCopyUtility).toBe(1);expect(adjusted.cards[0]).toEqual(d.cards[0]);const r=compareProfile(d,5,p);
    const adjustedUtility = r.adjusted.nonEngineUtility.value;
    const baseUtility = r.base.nonEngineUtility.value;
    if (adjustedUtility === null || baseUtility === null) {
      throw new Error('Expected complete utility assignments');
    }
    expect(adjustedUtility).toBeLessThan(baseUtility);
    expect(r.adjusted.independentStarterAccess).toEqual(r.base.independentStarterAccess)})
  it('rejects invalid override weights',()=>{expect(()=>profileDeck(deck,{name:'Bad',weights:[{card:'A',first:1,extra:3}]})).toThrow()})
})
