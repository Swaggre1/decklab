import { mkdir, readFile, readdir, writeFile, rename, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const defaultRoot = fileURLToPath(new URL('../public/', import.meta.url))
export async function cacheArtwork(ids, { root = defaultRoot, fetchImage = fetch, pause = ms => new Promise(resolve => setTimeout(resolve, ms)) } = {}) {
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 75 || ids.some(id => !Number.isSafeInteger(id) || id <= 0)) throw new Error('Choose 1–75 valid card IDs.')
  const unique = [...new Set(ids)]
  const { data } = JSON.parse(await readFile(join(root, 'card-library.local.json'), 'utf8'))
  const valid = new Set(data.map(card => card.id))
  if (unique.some(id => !valid.has(id))) throw new Error('A card is not in the local library.')
  const folder = join(root, 'card-art.local')
  await mkdir(folder, { recursive: true })
  const failed = []
  let downloaded = 0, reused = 0
  for (const [index,id] of unique.entries()) {
    const file = join(folder, `${id}.jpg`), temp = `${file}.tmp`
    try { if ((await stat(file)).size > 3) { const existing=await readFile(file); if(existing[0]===255&&existing[1]===216&&existing[existing.length-2]===255&&existing[existing.length-1]===217){reused++;continue} await rm(file,{force:true}) } } catch (e) { if (e.code !== 'ENOENT') throw e }
    let stop = false
    try {
      const response = await fetchImage(`https://images.ygoprodeck.com/images/cards_small/${id}.jpg`, { signal: AbortSignal.timeout(30000), redirect: 'error' })
      if (response.status === 429 || response.status === 403) stop = true
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const bytes = new Uint8Array(await response.arrayBuffer())
      if (bytes.length < 4 || bytes.length > 2_000_000 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[bytes.length-2] !== 255 || bytes[bytes.length-1] !== 217) throw new Error('Invalid JPEG')
      await writeFile(temp, bytes); await rename(temp, file); downloaded++
    } catch (e) { failed.push({ id, reason: String(e.message ?? e) }) }
    finally { await rm(temp, { force: true }) }
    if (stop) { for (const remaining of unique.slice(index + 1)) failed.push({ id: remaining, reason: 'Provider limit; batch stopped' }); break }
    if (index + 1 < unique.length) await pause(750)
  }
  const cached = (await readdir(folder)).filter(name => /^\d+\.jpg$/.test(name)).map(name => Number(name.slice(0,-4)))
  await writeFile(join(folder, 'manifest.json.tmp'), JSON.stringify(cached)); await rename(join(folder, 'manifest.json.tmp'), join(folder, 'manifest.json'))
  return { cached, downloaded, reused, failed }
}

export function artworkPlugin(options = {}) {
  let busy = false
  return { name: 'decklab-local-artwork', configureServer(server) {
    // Serve newly cached files immediately, even when the public folder watcher is disabled.
    server.middlewares.use('/card-art.local', async (req, res, next) => {
      const match = /^\/(manifest\.json|[1-9]\d*\.jpg)(?:\?.*)?$/.exec(req.url ?? '')
      if (!match || !['GET','HEAD'].includes(req.method)) return next()
      try {
        const bytes = await readFile(join(options.root ?? defaultRoot, 'card-art.local', match[1]))
        res.statusCode = 200; res.setHeader('Content-Type', match[1].endsWith('.jpg') ? 'image/jpeg' : 'application/json')
        res.setHeader('Cache-Control', match[1].endsWith('.jpg') ? 'private, max-age=86400' : 'no-store')
        res.end(req.method === 'HEAD' ? undefined : bytes)
      } catch (e) { if (e.code === 'ENOENT') return next(); res.statusCode = 500; res.end('Artwork unavailable') }
    })
    server.middlewares.use('/__decklab/artwork', async (req, res) => {
      const respond = (status, value) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control','no-store'); res.end(JSON.stringify(value)) }
      const host = req.headers.host ?? ''
      if (!/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host) || !['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)) return respond(403,{error:'Local access only.'})
      if (req.method !== 'POST' || req.headers.origin !== `http://${host}` || !req.headers['content-type']?.startsWith('application/json')) return respond(403,{error:'Same-origin JSON POST required.'})
      if (busy) return respond(409,{error:'An artwork download is already running.'})
      busy = true
      try {
        let body = ''
        for await (const chunk of req) { body += chunk; if (body.length > 4096) throw new Error('Request too large.') }
        const { ids } = JSON.parse(body)
        respond(200, await cacheArtwork(ids, options))
      } catch(e) { respond(400,{error:String(e.message ?? e)}) } finally { busy = false }
    })
  }}
}
