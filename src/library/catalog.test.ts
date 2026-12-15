import { describe, expect, test } from 'vitest'
import { matchCardName, parseLibrary, searchLibrary } from './catalog'
const data = [
  { id: 10, name: 'Test Fire', type: 'Effect Monster', desc: 'Draw a card.', attribute: 'FIRE', level: 5, atk: 0 },
  { id: 20, name: 'Test Spell', type: 'Spell Card', desc: 'Special Summon.', race: 'Normal' },
  { id: 30, name: 'Other Fire', type: 'Effect Monster', desc: 'Special Summon.', attribute: 'FIRE', level: 4, archetype: 'Example' },
]
const snapshot = { fetchedAt: '2026-12-15T00:00:00Z', data }
const { cards } = parseLibrary(snapshot)
describe('card library', () => {
  test('normalizes records without inventing missing stats', () => { expect(cards[1].atk).toBe(0); expect(cards[2].level).toBeNull() })
  test('searches names and passcodes', () => { expect(searchLibrary(cards,{query:' FIRE '}).length).toBe(2); expect(searchLibrary(cards,{query:'20'})[0].name).toBe('Test Spell') })
  test('combines filters and optional effect search', () => { expect(searchLibrary(cards,{attribute:'FIRE',level:5,type:'Effect Monster'}).length).toBe(1); expect(searchLibrary(cards,{query:'summon',effectText:true}).length).toBe(2); expect(searchLibrary(cards,{query:'summon'}).length).toBe(0) })
  test('matches full names only', () => { expect(matchCardName(cards,' test fire ')?.id).toBe(10); expect(matchCardName(cards,'fire')).toBeNull() })
  test('rejects invalid snapshots and duplicate IDs', () => { expect(() => parseLibrary({})).toThrow(); expect(() => parseLibrary({...snapshot,data:[data[0],data[0]]})).toThrow() })
})
