import { createServer } from 'vite'
import { readFile } from 'node:fs/promises'
const mdmLocalPlugin = { name: 'decklab-local-mdm', configureServer(server) { server.middlewares.use('/__decklab/mdm-feed', async (req,res)=>{ if(req.method!=='GET'){res.statusCode=405;res.end();return}try{const data=await readFile('.decklab-local/mdm-feed.json');res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');res.end(data)}catch{res.statusCode=404;res.end('No local snapshot')}}) } }
import { artworkPlugin } from './artwork-cache.mjs'
const server = await createServer({ plugins: [artworkPlugin(), mdmLocalPlugin], server: { host: 'localhost', strictPort: true, watch: { ignored: ['**/public/card-art.local/**'] } } })
await server.listen()
server.printUrls()
server.bindCLIShortcuts?.({ print: true })
