import { describe, expect, test } from 'vitest'
import { createCard, createDeck } from '../model/deck'
import { auditHand, deckChanges, physicalDeck, sampleHand } from './builderOperations'
import type { Deck } from '../model/deck'
const fixture=():Deck=>({...createDeck('Test'),cards:[{...createCard('Trap',3),roles:['hand-trap'],utilityCategory:'non-engine',activationTiming:'turn-zero',firstCopyUtility:5,additionalCopyUtility:1,brickSeverity:0,requiredInDeck:0},{...createCard('Starter',2),roles:['independent-starter'],utilityCategory:'engine',activationTiming:'own-turn',firstCopyUtility:4,additionalCopyUtility:0,brickSeverity:0,requiredInDeck:0},{...createCard('Target'),roles:[],utilityCategory:'engine',activationTiming:'own-turn',firstCopyUtility:0,additionalCopyUtility:0,brickSeverity:3,requiredInDeck:1}],extraDeck:[{name:'Link',quantity:1}]})
describe('builder tools',()=>{
  test('samples physical copies without including Extra Deck',()=>{const p=physicalDeck(fixture());const h=sampleHand(p,6,[],[],()=>0);expect(p.length).toBe(6);expect(new Set(h.map(c=>c.id)).size).toBe(6);expect(h.map(c=>c.name)).not.toContain('Link')})
  test('keeps locked slots and draws from remaining pool',()=>{const p=physicalDeck(fixture()),h=sampleHand(p,5,[],[],()=>0);const next=sampleHand(p,5,h,[0,3],()=>0.99);expect(next[0]).toEqual(h[0]);expect(next[3]).toEqual(h[3]);expect(new Set(next.map(c=>c.id)).size).toBe(5)})
  test('rejects impossible draws and duplicate locks',()=>{const p=physicalDeck(fixture());expect(()=>sampleHand(p,7)).toThrow();expect(()=>sampleHand(p,5,p,[0,0])).toThrow()})
  test('sixth card does not count for turn-zero utility',()=>{const d=fixture(),p=physicalDeck(d),h=[p[3],p[4],p[5],p[0],p[1],p[2]];const a=auditHand(d,h);expect(a.turnZero).toBe(6);expect(a.nonEngine).toBe(7);expect(a.engine).toBe(4);expect(a.duplicates).toBe(3);expect(a.failedGarnets).toEqual(['Target']);expect(a.brick).toBe(3)})
  test('unknown assignments do not become zero',()=>{const d={...fixture(),cards:[createCard('Unknown',3)]};const a=auditHand(d,physicalDeck(d));expect(a.engine).toBeNull();expect(a.nonEngine).toBeNull();expect(a.brick).toBeNull();expect(a.starters).toBeNull()})
  test('compares Main and Extra changes without counting zero-copy rows',()=>{const d=fixture(),next={...d,cards:[{...d.cards[0],quantity:2},...d.cards.slice(1),createCard('Unused',0)],extraDeck:[{name:'Link',quantity:2}]};expect(deckChanges(d,next)).toEqual([{zone:'Extra',name:'Link',before:1,after:2,delta:1},{zone:'Main',name:'Trap',before:3,after:2,delta:-1}])})
})
