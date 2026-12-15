import { describe, expect, it } from 'vitest'
import { createCard, createDeck, deckSize, extraDeckSize, validateDeck } from '../model/deck'
import { changeExtraQuantity, extraDeckEligible, extraQuantityFor } from './deckBridge'
import { parseLibrary } from './catalog'
import { structuralViolations } from '../optimization/search'
import { analyzeDeck } from '../math/analysis'
import { createDemoDeck } from '../workspace/demo'
import { exportAnnotatedDeck, exportPlainDeck, importDeckText } from '../io/deckFiles'
import { activeBuild, captureBaseline, createWorkspace, exportWorkspace, importWorkspace, updateActive } from '../workspace/workspace'
const base = {...createDeck(), cards:[createCard('Main',3)]}
describe('Extra Deck integration',()=>{
  it('routes Fusion, Synchro, Xyz and Link monsters including Pendulum hybrids',()=>{
    const cards=parseLibrary({fetchedAt:'2026-12-15T00:00:00Z',data:['Fusion Monster','Synchro Pendulum Effect Monster','XYZ Monster','Link Monster','Ritual Monster','Pendulum Effect Monster'].map((type,i)=>({id:i+1,name:`Card ${i}`,type,desc:''}))}).cards
    expect(cards.map(extraDeckEligible)).toEqual([true,true,true,true,false,false])
  })
  it('adds and removes independently of the Main Deck',()=>{
    const next=changeExtraQuantity(base,'Link',1)
    expect(extraDeckSize(next)).toBe(1);expect(deckSize(next)).toBe(3);expect(base.extraDeck).toBeUndefined()
    expect(extraQuantityFor(next,'LINK')).toBe(1);expect(extraDeckSize(changeExtraQuantity(next,'link',-1))).toBe(0)
  })
  it('rejects capacity, copy and cross-section conflicts',()=>{
    expect(()=>changeExtraQuantity({...base,extraDeck:Array.from({length:5},(_,i)=>({name:`Extra ${i}`,quantity:3}))},'New',1)).toThrow()
    expect(()=>changeExtraQuantity({...base,extraDeck:[{name:'Link',quantity:3}]},'Link',1)).toThrow()
    expect(()=>changeExtraQuantity(base,'Main',1)).toThrow()
    expect(validateDeck({...base,extraDeck:[{name:'Main',quantity:1}]})).not.toEqual([])
    expect(structuralViolations({...base,extraDeck:[{name:'Main',quantity:1}]},0,60)).toContain('Main: also present in Extra Deck')
  })
  it('round trips both annotated and named plain text',()=>{
    const next=changeExtraQuantity(base,'Link',1)
    expect(importDeckText(exportAnnotatedDeck(next)).deck).toEqual(next)
    expect(importDeckText(exportPlainDeck(next)).deck.extraDeck).toEqual(next.extraDeck)
  })
  it('leaves opening-hand analysis unchanged',()=>{
    const deck=createDemoDeck()
    const extra=changeExtraQuantity(deck,'Synthetic Link',1)
    expect(analyzeDeck(extra,5)).toEqual(analyzeDeck(deck,5))
    expect(analyzeDeck(extra,6)).toEqual(analyzeDeck(deck,6))
  })
  it('persists Extra Decks and frozen baselines without changing legacy data',()=>{
    const next=changeExtraQuantity(base,'Link',1)
    const w=captureBaseline(updateActive(createWorkspace(),{deck:next}))
    const changed=updateActive(w,{deck:changeExtraQuantity(next,'Link',1)})
    const restored=activeBuild(importWorkspace(exportWorkspace(changed)))
    expect(restored.deck.extraDeck?.[0].quantity).toBe(2);expect(restored.baseline?.extraDeck?.[0].quantity).toBe(1)
    expect(validateDeck(base)).toEqual([])
  })
})
