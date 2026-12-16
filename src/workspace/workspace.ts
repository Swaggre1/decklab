import { createDeck, validateDeck } from '../model/deck'
import type { Deck } from '../model/deck'
import { validProject, validReferences } from '../competitive/model'
import type { Project, ReferenceDeck } from '../competitive/model'

export const STORAGE_KEY = 'decklab.workspace.v1'
export interface Build {
  id: number
  deck: Deck
  original: Deck | null
  baseline: Deck | null
  project?: Project
}
export interface Workspace {
  workspaceVersion: 1
  activeId: number
  nextId: number
  builds: Build[]
  dark: boolean
  hand: 5 | 6
  /** Optional reusable package snapshots; included in workspace backups. */
  packages?: Deck[]
  research?: ReferenceDeck[]
}
export type StoragePort = Pick<Storage, 'getItem' | 'setItem'>
export type LoadResult = { workspace: Workspace; problem: string | null }
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T
const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const id = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0

export function createWorkspace(): Workspace {
  return { workspaceVersion: 1, activeId: 1, nextId: 2, builds: [{ id: 1, deck: createDeck(), original: null, baseline: null }], dark: true, hand: 5 }
}
export function activeBuild(w: Workspace): Build {
  const build = w.builds.find(b => b.id === w.activeId)
  if (!build) throw new Error('Active build is missing')
  return build
}
export function updateActive(w: Workspace, patch: Partial<Omit<Build, 'id'>>): Workspace {
  return { ...w, builds: w.builds.map(b => b.id === w.activeId ? { ...b, ...patch } : b) }
}
export function addBuild(w: Workspace, deck: Deck, original: Deck | null = null, baseline: Deck | null = null): Workspace {
  if (w.nextId >= Number.MAX_SAFE_INTEGER) throw new Error('Build ID limit reached')
  return { ...w, activeId: w.nextId, nextId: w.nextId + 1, builds: [...w.builds, { id: w.nextId, deck: clone(deck), original: clone(original), baseline: clone(baseline) }] }
}
export function duplicateActive(w: Workspace): Workspace {
  const b = activeBuild(w)
  return addBuild(w, { ...b.deck, name: `${b.deck.name} (copy)` }, b.original, b.baseline)
}
export function selectBuild(w: Workspace, buildId: number): Workspace {
  if (!w.builds.some(b => b.id === buildId)) throw new Error('Unknown build')
  return { ...w, activeId: buildId }
}
export function deleteActive(w: Workspace): Workspace {
  const builds = w.builds.filter(b => b.id !== w.activeId)
  if (!builds.length) return updateActive(w, { deck: createDeck(), original: null, baseline: null, project: undefined })
  return { ...w, builds, activeId: builds[0].id }
}
export function captureBaseline(w: Workspace): Workspace {
  return updateActive(w, { baseline: clone(activeBuild(w).deck) })
}
export function restoreOriginal(w: Workspace): Workspace {
  const b = activeBuild(w)
  if (!b.original) throw new Error('No original import')
  return updateActive(w, { deck: clone(b.original) })
}
export function validateWorkspace(value: unknown): string[] {
  if (!record(value) || value.workspaceVersion !== 1) return ['Unsupported workspace version']
  const errors: string[] = []
  if (typeof value.dark !== 'boolean' || (value.hand !== 5 && value.hand !== 6)) errors.push('Invalid display settings')
  if (!id(value.activeId) || !id(value.nextId)) errors.push('Invalid workspace IDs')
  const ids = new Set<number>()
  if (!Array.isArray(value.builds) || !value.builds.length) return [...errors, 'Workspace needs at least one build']
  for (const [i, build] of value.builds.entries()) {
    if (!record(build) || !id(build.id)) { errors.push(`Build ${i+1}: invalid ID`); continue }
    if (ids.has(build.id)) errors.push('Duplicate build ID')
    ids.add(build.id)
    if (typeof value.nextId === 'number' && build.id >= value.nextId) errors.push('Build ID exceeds allocator')
    if (build.project !== undefined && !validProject(build.project)) errors.push(`Build ${i+1}: invalid journal`)
    for (const field of ['deck','original','baseline'] as const) {
      if (field !== 'deck' && build[field] === null) continue
      errors.push(...validateDeck(build[field]).map(e => `Build ${i+1} ${field}: ${e}`))
    }
  }
  if (value.research !== undefined && !validReferences(value.research)) errors.push('Invalid research library')
  if (value.packages !== undefined) {
    if (!Array.isArray(value.packages)) errors.push('Packages must be an array')
    else {
      const names = new Set<string>()
      for (const [i, pack] of value.packages.entries()) {
        errors.push(...validateDeck(pack).map(e => `Package ${i+1}: ${e}`))
        if (record(pack) && typeof pack.name === 'string') {
          const key = pack.name.trim().toLowerCase()
          if (names.has(key)) errors.push('Duplicate package name')
          names.add(key)
        }
      }
    }
  }
  if (typeof value.activeId !== 'number' || !ids.has(value.activeId)) errors.push('Active build is missing')
  return errors
}
export function exportWorkspace(w: Workspace): string {
  const errors = validateWorkspace(w)
  if (errors.length) throw new Error(errors.join('\n'))
  return JSON.stringify(w, null, 2) + '\n'
}
export function importWorkspace(text: string): Workspace {
  const value: unknown = JSON.parse(text.replace(/^\uFEFF/, ''))
  const errors = validateWorkspace(value)
  if (errors.length) throw new Error(errors.join('\n'))
  return value as Workspace
}
/** Never replace inaccessible or corrupt storage automatically. */
export function loadWorkspace(storage: StoragePort): LoadResult {
  try {
    const raw = storage.getItem(STORAGE_KEY)
    return { workspace: raw === null ? createWorkspace() : importWorkspace(raw), problem: null }
  } catch (e) { return { workspace: createWorkspace(), problem: `Existing local data could not be loaded: ${String(e)}. Automatic saving is paused.` } }
}
/** Validate before writing; invalid in-progress edits leave the last valid save intact. */
export function saveWorkspace(storage: StoragePort, w: Workspace): void {
  storage.setItem(STORAGE_KEY, exportWorkspace(w))
}
