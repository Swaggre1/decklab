import { describe, expect, it } from 'vitest'
import { createCard, createDeck } from '../model/deck'
import { activeBuild, addBuild, captureBaseline, createWorkspace, deleteActive, duplicateActive, exportWorkspace, importWorkspace, loadWorkspace, restoreOriginal, saveWorkspace, selectBuild, STORAGE_KEY, updateActive, validateWorkspace } from './workspace'
import type { StoragePort } from './workspace'
function memory(): StoragePort {
  const map = new Map<string, string>()
  return { getItem: k => map.get(k) ?? null, setItem: (k,v) => { map.set(k,v) } }
}
function imported() {
  const deck = { ...createDeck('Example'), cards: [createCard('A',2)] }
  return addBuild(createWorkspace(), deck, deck)
}
describe('local workspaces', () => {
  it('creates and reloads a valid empty workspace', () => {
    const s = memory(); const w = createWorkspace()
    expect(loadWorkspace(s)).toEqual({workspace:w,problem:null})
    expect(validateWorkspace(w)).toEqual([])
    saveWorkspace(s,w); expect(loadWorkspace(s).workspace).toEqual(w)
  })
  it('keeps separate builds and restores active selection and display settings', () => {
    const s = memory(); const w = {...imported(),dark:false,hand:6 as const}
    saveWorkspace(s,w); const restored = loadWorkspace(s).workspace
    expect(restored).toEqual(w); expect(activeBuild(selectBuild(restored,1)).deck.cards).toEqual([])
  })
  it('preserves original and baseline across edits and duplication', () => {
    const w = captureBaseline(imported()); const b = activeBuild(w)
    const edited = updateActive(w,{deck:{...b.deck,cards:[createCard('A',3)]}})
    const copy = duplicateActive(edited)
    expect(activeBuild(copy).deck.cards[0].quantity).toBe(3)
    expect(activeBuild(copy).baseline?.cards[0].quantity).toBe(2)
    expect(activeBuild(copy).original?.cards[0].quantity).toBe(2)
    expect(activeBuild(copy).baseline).not.toBe(b.baseline)
    expect(activeBuild(restoreOriginal(copy)).deck.cards[0].quantity).toBe(2)
  })
  it('resets the final build in place without allocating more IDs', () => {
    const w = deleteActive(createWorkspace())
    expect(w.builds).toHaveLength(1); expect(w.activeId).toBe(1)
    expect(deleteActive(w)).toEqual(w); expect(w.nextId).toBe(2)
    const last = deleteActive(deleteActive(selectBuild(imported(),1)))
    expect(last.activeId).toBe(2); expect(last.nextId).toBe(3)
    expect(activeBuild(last).original).toBeNull(); expect(activeBuild(last).deck.cards).toEqual([])
    expect(activeBuild(deleteActive(imported())).id).toBe(1)
    expect(() => selectBuild(w,99)).toThrow()
  })
  it('round trips a complete backup with candidate cards and snapshots', () => {
    const w = captureBaseline(imported()); const b = activeBuild(w)
    const edited = updateActive(w,{deck:{...b.deck,cards:[...b.deck.cards,createCard('Candidate',0)]}})
    expect(importWorkspace(exportWorkspace(edited))).toEqual(edited)
  })
  it('rejects invalid IDs, versions, missing snapshots and bad deck metadata', () => {
    const w = imported()
    for(const bad of [{...w,workspaceVersion:2},{...w,activeId:99},{...w,nextId:1},{...w,builds:[w.builds[0],w.builds[0]]},{...w,builds:[{...w.builds[0],original:undefined}]},updateActive(w,{deck:createDeck('')})]) {
      expect(() => importWorkspace(JSON.stringify(bad))).toThrow()
    }
  })
  it('never overwrites the last valid save with invalid edits', () => {
    const s = memory(); const w = imported(); saveWorkspace(s,w)
    expect(() => saveWorkspace(s,updateActive(w,{deck:createDeck('')}))).toThrow()
    expect(loadWorkspace(s).workspace).toEqual(w)
  })
  it('reports malformed storage without deleting the original bytes', () => {
    const s = memory(); s.setItem(STORAGE_KEY,'bad json')
    expect(loadWorkspace(s).problem).not.toBeNull(); expect(s.getItem(STORAGE_KEY)).toBe('bad json')
  })
  it('handles unavailable browser storage without silently claiming a save', () => {
    const s = {getItem:()=>{throw new Error('blocked')},setItem:()=>{throw new Error('quota')}}
    expect(loadWorkspace(s).problem).not.toBeNull(); expect(() => saveWorkspace(s,createWorkspace())).toThrow('quota')
  })
})
