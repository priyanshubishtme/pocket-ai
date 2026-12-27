import { expect, it } from 'vitest'
import { exampleBatch } from '../server/fixtures'
import { defaults } from '../shared/model'
import { verify } from '../shared/verify'
import type { Event } from '../shared/desk'
import { unzipSync, strFromU8 } from 'fflate'
process.env.SQLITE_PATH = ':memory:'
delete process.env.DATABASE_URL
delete process.env.S3_BUCKET
const { init } = await import('../server/store')
const { append, decide, view } = await import('../server/desk')
const { bank, audit } = await import('../server/export')
const { embeddedWorker } = await import('../server/worker')
it('wakes for a second upload that arrives during an empty queue check', async () => {
  let checks = 0
  const wake = embeddedWorker(async () => {
    checks++
    return checks === 2
  })
  await Promise.all([wake(), wake()])
  expect(checks).toBe(3)
  await wake()
  expect(checks).toBe(4)
})
const user = { desk: 'demo', by: defaults.approver, demo: true }
const batch = exampleBatch()
const base = { run: 'a', at: '2026-12-27', by: user.by }
const events: Event[] = [
  { ...base, kind: 'queued' },
  { ...base, kind: 'checked', batch, results: verify(batch, defaults) },
]
const approve = (...ids: number[]) => ({ kind: 'approve' as const, ids, on: '2099-01-01' })
it('logs threshold changes, rechecks prices and keeps the assigned approver', () => {
  const action = decide(user, events, { kind: 'policy', policy: { ...defaults, price: 6 } })
  expect(action.by).toBe(user.by)
  expect(action.results?.[17].status).toBe('Pass')
  expect(action.results?.[14].status).toBe('Block')
  expect(() =>
    decide(user, events, { kind: 'policy', policy: { ...defaults, approver: 'other' } }),
  ).toThrow()
  expect(() => decide({ ...user, by: 'other' }, [...events, action], approve(16))).toThrow()
  expect(() =>
    decide(user, [...events, decide(user, events, approve(0))], { kind: 'policy', policy: defaults }),
  ).toThrow()
})
it('scopes approvals on the server and exports only that amount', async () => {
  const action = decide(user, events, approve(12))
  const state = view(user, [...events, action])
  expect(state.payments[0]).toMatchObject({ amount: 11705600, payee: 'Sharma Industrial Supplies' })
  expect(bank(state.payments)).toContain('"117056.00"')
  expect(bank(state.payments).trim().split('\n')).toHaveLength(2)
  const pack = unzipSync(await audit([...events, action], 'a'))
  expect(JSON.parse(strFromU8(pack['audit.json'])).events[2]).toEqual(action)
  expect(() => decide(user, [...events, action], approve(12))).toThrow()
})
it.each([[14], [15], [18], [13], [0, 12], [0, 0]])('refuses invalid approvals %i', (...ids) =>
  expect(() => decide(user, events, approve(...ids))).toThrow(),
)
it('prevents concurrent decisions at the same revision', async () => {
  await init()
  await append('demo', 0, events[0])
  await expect(append('demo', 0, events[0])).rejects.toThrow('changed')
})
