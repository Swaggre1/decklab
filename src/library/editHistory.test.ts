import { describe, expect, test } from 'vitest'
import { createCard, createDeck } from '../model/deck'
import { emptyHistory, recordEdit, redoEdit, undoEdit } from './editHistory'
const deck = (quantity: number) => ({ ...createDeck('Example'), cards: [createCard('Starter', quantity)] })
describe('visual editing history', () => {
  test('undo and redo restore exact deck snapshots', () => {
    const a = deck(1), b = deck(2), c = {...deck(3), extraDeck:[{name:'Extra',quantity:1}]}
    const history = recordEdit(recordEdit(emptyHistory(),a,b),b,c)
    const u = undoEdit(history,c)!
    expect(u.deck).toEqual(b)
    const u2 = undoEdit(u.history,u.deck)!
    expect(u2.deck).toEqual(a)
    const r = redoEdit(u2.history,u2.deck)!
    expect(r.deck).toEqual(b)
    expect(redoEdit(r.history,r.deck)!.deck).toEqual(c)
  })
  test('a new edit after undo clears redo', () => {
    const a=deck(1), b=deck(2), u=undoEdit(recordEdit(emptyHistory(),a,b),b)!
    expect(recordEdit(u.history,u.deck,deck(3)).future).toEqual([])
  })
  test('snapshots do not alias mutable source or restored decks', () => {
    const a=deck(1), b=deck(2), h=recordEdit(emptyHistory(),a,b)
    a.cards[0].quantity=3
    const u=undoEdit(h,b)!
    expect(u.deck.cards[0].quantity).toBe(1)
    u.deck.cards[0].quantity=0
    expect(h.past[0].cards[0].quantity).toBe(1)
  })
  test('ignores identical edits, bounds history, and handles empty history', () => {
    const a=deck(1), h=emptyHistory()
    expect(recordEdit(h,a,structuredClone(a))).toBe(h)
    expect(undoEdit(h,a)).toBeNull()
    expect(redoEdit(h,a)).toBeNull()
    let many=h
    for(let i=0;i<40;i++) many=recordEdit(many,{...a,name:String(i)},{...a,name:String(i+1)})
    expect(many.past.length).toBe(30)
  })
})
