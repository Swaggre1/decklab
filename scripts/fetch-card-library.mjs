import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const directory = new URL('../public/', import.meta.url)
const target = new URL('card-library.local.json', directory)
const temp = new URL('card-library.local.json.tmp', directory)
const endpoint = 'https://db.ygoprodeck.com/api/v7/cardinfo.php?format=master%20duel'

function validate(data) {
  if (!Array.isArray(data?.data) || !data.data.length) throw new Error('No cards returned by the provider')
  const ids = new Set()
  for (const card of data.data) {
    if (!Number.isSafeInteger(card?.id) || card.id <= 0 || typeof card.name !== 'string' || !card.name.trim() || typeof card.type !== 'string' || typeof card.desc !== 'string' || ids.has(card.id)) throw new Error('Invalid or duplicate card in provider response')
    ids.add(card.id)
  }
  return data.data.length
}

async function main() {
  if (!process.argv.includes('--refresh')) {
    try {
      const saved = JSON.parse(await readFile(target, 'utf8'))
      console.log(`Using cached library: ${validate(saved).toLocaleString()} cards. Use --refresh to update deliberately.`)
      return
    } catch (error) {
      if (error?.code !== 'ENOENT') throw new Error('Existing cache is invalid. Run again with --refresh to replace it.', { cause: error })
    }
  }
  console.log('Downloading Master Duel card data from YGOPRODeck (one request)…')
  const response = await fetch(endpoint, { signal: AbortSignal.timeout(120_000) })
  if (!response.ok) throw new Error(`Provider returned HTTP ${response.status}`)
  const source = await response.json()
  const count = validate(source)
  const data = source.data.map(({ id, name, type, desc, frameType, race, attribute, archetype, level, atk, def, linkval }) => ({ id, name, type, desc, frameType, race, attribute, archetype, level, atk, def, linkval }))
  await mkdir(directory, { recursive: true })
  try {
    await writeFile(temp, JSON.stringify({ fetchedAt: new Date().toISOString(), source: endpoint, data }), 'utf8')
    await rename(temp, target)
  } finally {
    await rm(temp, { force: true })
  }
  console.log(`Saved ${count.toLocaleString()} cards to ${fileURLToPath(target)}`)
}
main().catch(error => { console.error(error.message); process.exitCode = 1 })
