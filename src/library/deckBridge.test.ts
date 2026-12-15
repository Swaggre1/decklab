import { describe, expect, test } from 'vitest'
import { createDeck, createCard, validateDeck } from '../model/deck'
import { parseLibrary } from './catalog'
import { changeLibraryQuantity, indexLibrary, lookupLibrary, mainDeckEligible, quantityFor } from './deckBridge'
const {cards} = parseLibrary({fetchedAt:'2026-12-15T00:00:00Z',data:[{id:1,name:'Example',type:'Effect Monster',desc:'Test'},{id:2,name:'Extra',type:'Link Monster',desc:'Test'}]})
const card=cards[0]
describe('visual deck bridge',()=>{
  test('adds a real card with unknown assignments without mutating original',()=>{const d=createDeck();const n=changeLibraryQuantity(d,card,1);expect(d.cards.length).toBe(0);expect(n.cards[0].roles).toBeNull();expect(validateDeck(n)).toEqual([])})
  test('matches names case-insensitively and preserves assignments through zero',()=>{const d={...createDeck(),cards:[{...createCard('EXAMPLE'),firstCopyUtility:5}]};const zero=changeLibraryQuantity(d,card,-1);const n=changeLibraryQuantity(zero,card,1);expect(quantityFor(n,card)).toBe(1);expect(n.cards[0].firstCopyUtility).toBe(5);expect(n.cards.length).toBe(1)})
  test('rejects exceeding copy limits',()=>{expect(()=>changeLibraryQuantity(createDeck(),card,-1)).toThrow();expect(()=>changeLibraryQuantity({...createDeck(),cards:[createCard('Example',3)]},card,1)).toThrow()})
  test('rejects adding above 60 cards',()=>{const d={...createDeck(),cards:Array.from({length:20},(_,i)=>createCard(`Filler ${i}`,3))};expect(()=>changeLibraryQuantity(d,card,1)).toThrow()})
  test('separates Extra Deck card types',()=>{expect(mainDeckEligible(cards[1])).toBe(false);expect(()=>changeLibraryQuantity(createDeck(),cards[1],1)).toThrow()})
  test('never guesses an unmatched or ambiguous card',()=>{expect(lookupLibrary(indexLibrary(cards),' Example ')?.id).toBe(1);expect(lookupLibrary(indexLibrary(cards),'Exam')).toBeNull();expect(lookupLibrary(indexLibrary([...cards,{...card,id:3}]),'Example')).toBeNull()})
})
