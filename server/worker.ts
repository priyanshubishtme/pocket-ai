import { init } from './store'
import { processNext } from './desk'
import { setTimeout as delay } from 'node:timers/promises'
// Coalesce simultaneous uploads. An idle combined service makes no polling queries.
export function embeddedWorker(next = processNext) {
  let running = false
  let requested = false
  return async function wake() {
    requested = true
    if (running) return
    running = true
    try {
      do {
        requested = false
        try {
          while (await next()) {
            /* drain persisted jobs, including interrupted runs */
          }
        } catch {
          console.error('Queue unavailable. Retrying.')
          requested = true
          await delay(5000)
        }
      } while (requested)
    } finally {
      running = false
    }
  }
}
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
