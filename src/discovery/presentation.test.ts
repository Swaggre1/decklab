import {describe,it,expect} from 'vitest'
import {chooseCover,engineLabel,groupReferences,discoveryNames} from './presentation'
import type {LibraryCard} from '../library/catalog'
import type {ReferenceDeck} from '../competitive/model'
import {createCard,createDeck} from '../model/deck'
const card=(name:string,id:number,archetype='',type='Effect Monster'):LibraryCard=>({id,name,type,archetype,description:'',frame:'',race:'',attribute:'',level:null,link:null,atk:null,def:null})
const ref=(id:string,archetype:string,engines:string[],date='2026-12-16')=>({id,archetype,engines,date,source:'',kind:'ranked' as const,result:'Master I',deck:{...createDeck(id),cards:[createCard('Fallback',1)]}})
describe('Discovery presentation',()=>{
 it('groups case-insensitive names and preserves every row',()=>{const rows=[ref('1','Unchained',['B','A']),ref('2','unchained',['A','B']),ref('3','Unchained',[]),ref('4','Rikka',[])];const groups=groupReferences(rows);expect(groups.length).toBe(2);expect(groups[0].rows.length).toBe(3);expect(groups[0].variants[0].rows.length).toBe(2);expect(groups.flatMap(g=>g.variants.flatMap(v=>v.rows)).length).toBe(4)})
 it('does not assume no engine tags means pure',()=>{expect(engineLabel(ref('1','Rikka',[]))).toBe('No engine tags');const r:ReferenceDeck=ref('1','Rikka',['B','A','A']);expect(engineLabel(r)).toBe('A + B')})
 it('covers aliases and uses a matched list card for unmatched archetype labels',()=>{const cards=[card('Stardust Dragon',1),card('Red Dragon Archfiend',2),card('Fallback',3),card('Black Chaos',4)];const covers=chooseCover(cards,[ref('1','Synchrons',[]),ref('2','Resonators',[]),ref('3','Unknown deck',[]),ref('4','Chaos Ritual',[])]);expect(covers.get('synchrons')?.id).toBe(1);expect(covers.get('resonators')?.id).toBe(2);expect(covers.get('unknown deck')?.id).toBe(3);expect(covers.get('chaos ritual')?.id).toBe(4)})
})
it('prioritizes competitive and recognizable catalog archetypes without malformed categories',()=>{const cards=[card('1',1,'Unchained'),card('2',2,'| supports_archetypes Power Patron'),card('3',3,'Adventurer Token'),card('4',4,'Rikka'),card('5',5,'Rikka'),card('6',6,'Rikka')];expect(discoveryNames(cards,[ref('x','Chaos Ritual',[])],true)).toEqual(['Chaos Ritual','Unchained','Rikka']);expect(discoveryNames(cards,[])).toEqual(['Unchained','Rikka'])})
