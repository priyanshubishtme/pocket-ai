import { init } from './store'
import { processNext } from './desk'
import { setTimeout as delay } from 'node:timers/promises'
export async function work() {
  while (true) {
    try {
      if (await processNext()) continue
    } catch {
      console.error('Queue unavailable. Retrying.')
    }
    await delay(1200)
  }
}
if (process.argv[1]?.endsWith('worker.ts')) {
  await init()
  await work()
}
