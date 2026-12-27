import { api } from './api'
import { init } from './store'
import { work } from './worker'
const production = process.argv.includes('--production')
await init()
const app = await api(production)
const url = await app.listen({
  port: production ? Number(process.env.PORT ?? 3180) : 3100,
  host: production && process.env.RENDER === 'true' ? '0.0.0.0' : '127.0.0.1',
})
if (process.env.EXTERNAL_WORKER !== 'true') void work()
if (!production) {
  const vite = await (await import('vite')).createServer()
  await vite.listen()
  vite.printUrls()
} else console.log('Vouch running at ' + url)
