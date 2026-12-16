import { describe, expect, it } from 'vitest'
import { normalizeMdm } from './mdmFeed'
import { deckSize, extraDeckSize } from '../model/deck'
import { ratios } from './model'
const entry=(id:string,name:string,amount:number)=>({card:{_id:id,name},amount})
const sample={_id:'one',author:{username:'Player'},created:'2026-12-16T00:00:00Z',deckType:{name:'Example'},rankedType:{name:'Master I'},main:[entry('starter','Starter',1),entry('starter','Starter',2),...Array.from({length:12},(_,i)=>entry(`f${i}`,`Filler ${i}`,3)),entry('last','Last',1)],extra:[entry('extra','Extra',1)],side:[],url:'/master-i/example/',engines:[],illegal:false}
describe('MDM competitive feed',()=>{
 it('merges duplicate rows by identity and retains exact deck sizes',()=>{const {references,rejected}=normalizeMdm([sample]);expect(rejected).toEqual([]);expect(deckSize(references[0].deck)).toBe(40);expect(extraDeckSize(references[0].deck)).toBe(1);expect(references[0].deck.cards[0].quantity).toBe(3);expect(references[0].deck.cards[0].roles).toBeNull()})
 it('supports plain-string player names and deduplicates deck IDs',()=>{const {references}=normalizeMdm([{...sample,author:'Player'},sample]);expect(references.length).toBe(1);expect(references[0].author).toBe('Player');expect(references[0].kind).toBe('ranked')})
 it('rejects corrupt quantities, incomplete lists and unsafe URLs',()=>{const {references,rejected}=normalizeMdm([{...sample,main:[entry('x','X',4)]},{...sample,main:[]},{...sample,url:'https://example.org/deck'}]);expect(references).toEqual([]);expect(rejected.length).toBe(3)})
 it('feeds exact usage calculations, including decks where a card is absent',()=>{const {references}=normalizeMdm([sample,{...sample,_id:'two',main:sample.main.map(c=>c.card._id==='starter'?entry('replacement','Replacement',c.amount):c)}]);const row=ratios(references,references[0].deck).find(c=>c.name==='Starter');expect(row?.counts).toEqual([1,0,0,1]);expect(row?.inclusion).toBe(.5)})
})
