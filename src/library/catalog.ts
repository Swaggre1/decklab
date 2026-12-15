/** Provider facts only. No strategic assignments are inferred. */
export interface LibraryCard {
  id: number
  name: string
  type: string
  description: string
  frame: string
  race: string
  attribute: string
  archetype: string
  level: number | null
  link: number | null
  atk: number | null
  def: number | null
}
export interface LibrarySnapshot { fetchedAt: string; cards: LibraryCard[] }
export interface LibraryFilters { query?: string; type?: string; attribute?: string; level?: number; effectText?: boolean }
function object(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function optionalText(value: unknown): string { return typeof value === 'string' ? value : '' }
function optionalNumber(value: unknown): number | null { return typeof value === 'number' && Number.isFinite(value) ? value : null }
export function parseLibrary(value: unknown): LibrarySnapshot {
  if (!object(value) || typeof value.fetchedAt !== 'string' || !Number.isFinite(Date.parse(value.fetchedAt)) || !Array.isArray(value.data) || !value.data.length) throw new Error('Invalid or empty library snapshot')
  const ids = new Set<number>()
  const cards = value.data.map((item: unknown): LibraryCard => {
    if (!object(item) || typeof item.id !== 'number' || !Number.isSafeInteger(item.id) || item.id <= 0 || typeof item.name !== 'string' || !item.name.trim() || typeof item.type !== 'string' || typeof item.desc !== 'string' || ids.has(item.id)) throw new Error('Invalid or duplicate card record')
    ids.add(item.id)
    return { id: item.id, name: item.name, type: item.type, description: item.desc, frame: optionalText(item.frameType), race: optionalText(item.race), attribute: optionalText(item.attribute), archetype: optionalText(item.archetype), level: optionalNumber(item.level), link: optionalNumber(item.linkval), atk: optionalNumber(item.atk), def: optionalNumber(item.def) }
  }).sort((a,b) => a.name.localeCompare(b.name))
  return { fetchedAt: value.fetchedAt, cards }
}
export function searchLibrary(cards: readonly LibraryCard[], filters: LibraryFilters = {}): LibraryCard[] {
  const query = (filters.query ?? '').trim().toLowerCase()
  return cards.filter(card => (!filters.type || card.type === filters.type) && (!filters.attribute || card.attribute === filters.attribute) && (filters.level === undefined || card.level === filters.level) && (!query || card.name.toLowerCase().includes(query) || String(card.id) === query || (filters.effectText && card.description.toLowerCase().includes(query)) || card.archetype.toLowerCase().includes(query)))
}
export function matchCardName(cards: readonly LibraryCard[], name: string): LibraryCard | null {
  const matches = cards.filter(card => card.name.trim().toLowerCase() === name.trim().toLowerCase())
  return matches.length === 1 ? matches[0] : null
}
