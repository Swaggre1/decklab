import { describe,it,expect } from 'vitest'
import { createDeck,createCard } from '../model/deck'
import { copies,groupDistribution,jointGroups,ratioChanges,groupAccess } from './practical'
const deck={...createDeck('Fixture'),cards:[createCard('A',2),createCard('B',2),createCard('C',1),createCard('Other',3)]}
describe('Practical opening-hand analysis',()=>{
 it('does not double-count duplicate group names',()=>{expect(copies(deck,['A','a','B'])).toBe(4);expect(groupDistribution(deck,['A','B'],5).reduce((x,y)=>x+y,0)).toBeCloseTo(1,12)})
 it('counts overlapping groups against every physical hand',()=>{const pool=['A','A','B','B','C','Other','Other','Other'];const x=jointGroups(deck,['A','C'],['B','C'],3,1,2);const hist=[0,0,0,0];let n=0;for(let i=0;i<pool.length;i++)for(let j=i+1;j<pool.length;j++)for(let k=j+1;k<pool.length;k++){const hand=[pool[i],pool[j],pool[k]],a=hand.some(c=>c==='A'||c==='C'),b=hand.filter(c=>c==='B'||c==='C').length>=2;hist[a&&b?0:a?1:b?2:3]++;n++}expect(x.both).toBeCloseTo(hist[0]/n,12);expect(x.onlyA).toBeCloseTo(hist[1]/n,12);expect(x.onlyB).toBeCloseTo(hist[2]/n,12);expect(x.neither).toBeCloseTo(hist[3]/n,12);expect(x.bGivenA).toBeCloseTo(hist[0]/(hist[0]+hist[1]),12)})
 it('reports null conditional probability for impossible A',()=>{expect(jointGroups(deck,[],['B'],3,1,1).bGivenA).toBeNull()})
 it('matches a single group when both groups are identical',()=>{expect(jointGroups(deck,['A'],['A'],3,1,1).both).toBeCloseTo(groupAccess(deck,['A'],3),12)})
 it('compares removals, additions and Extra Deck independently',()=>{const before={...deck,extraDeck:[{name:'X',quantity:1}]};const after={...deck,cards:[createCard('A',3),createCard('Other',3),createCard('D',2)],extraDeck:[{name:'Y',quantity:1}]};const rows=ratioChanges(after,before);expect(rows.find(r=>r.name==='B')?.after).toBe(0);expect(rows.find(r=>r.name==='D')?.before).toBe(0);expect(rows.find(r=>r.name==='X')?.zone).toBe('extra')})
})
