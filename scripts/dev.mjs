import { createServer } from 'vite'
import { artworkPlugin } from './artwork-cache.mjs'
const server = await createServer({ plugins: [artworkPlugin()], server: { host: 'localhost', strictPort: true, watch: { ignored: ['**/public/card-art.local/**'] } } })
await server.listen()
server.printUrls()
server.bindCLIShortcuts?.({ print: true })
