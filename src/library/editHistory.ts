import type { Deck } from '../model/deck'

/** Session-only deck history, independent of saved baselines and package storage. */
export interface EditHistory { past: Deck[]; future: Deck[] }
const LIMIT = 30
export function emptyHistory(): EditHistory { return { past: [], future: [] } }
export function recordEdit(history: EditHistory, current: Deck, next: Deck): EditHistory {
  if (JSON.stringify(current) === JSON.stringify(next)) return history
  return { past: [...history.past, structuredClone(current)].slice(-LIMIT), future: [] }
}
export function undoEdit(history: EditHistory, current: Deck): { history: EditHistory; deck: Deck } | null {
  const previous = history.past.at(-1)
  if (!previous) return null
  return { deck: structuredClone(previous), history: { past: history.past.slice(0, -1), future: [structuredClone(current), ...history.future] } }
}
export function redoEdit(history: EditHistory, current: Deck): { history: EditHistory; deck: Deck } | null {
  const next = history.future[0]
  if (!next) return null
  return { deck: structuredClone(next), history: { past: [...history.past, structuredClone(current)].slice(-LIMIT), future: history.future.slice(1) } }
}
