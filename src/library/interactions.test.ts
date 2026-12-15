import { describe, expect, test } from 'vitest'
import { createDeck, createCard } from '../model/deck'
import { parseLibrary } from './catalog'
import { indexLibrary } from './deckBridge'
import { addToZone, deckArtworkIds } from './interactions'
const {cards:[extra,main]} = parseLibrary({fetchedAt:'2026-12-15T00:00:00Z',data:[{id:1,name:'Main',type:'Effect Monster',desc:'Test'},{id:2,name:'Extra',type:'Link Monster',desc:'Test'}]})
describe('visual interactions',()=>{
  test('adds a Main Deck copy without changing source',()=>{const d=createDeck();expect(addToZone(d,main,'main').cards[0].quantity).toBe(1);expect(d.cards.length).toBe(0)})
  test('adds an Extra Deck copy without affecting Main Deck',()=>{const d=addToZone(createDeck(),extra,'extra');expect(d.cards.length).toBe(0);expect(d.extraDeck).toEqual([{name:'Extra',quantity:1}])})
  test('rejects incorrect drop zones',()=>{expect(()=>addToZone(createDeck(),extra,'main')).toThrow();expect(()=>addToZone(createDeck(),main,'extra')).toThrow()})
  test('keeps structural quantity limits',()=>{const d={...createDeck(),cards:[createCard('Main',3)]};expect(()=>addToZone(d,main,'main')).toThrow()})
  test('requests unique uncached active IDs across both decks',()=>{const d={...createDeck(),cards:[createCard('Main',3),createCard('Unknown',1),createCard('Inactive',0)],extraDeck:[{name:'Extra',quantity:2}]};expect(deckArtworkIds(d,indexLibrary([main,extra]),new Set([1]))).toEqual({ids:[2],unmatched:['Unknown']})})
  test('does not guess ambiguous names',()=>{const d={...createDeck(),cards:[createCard('Main')]};expect(deckArtworkIds(d,indexLibrary([main,{...main,id:3}]),new Set())).toEqual({ids:[],unmatched:['Main']})})
})
