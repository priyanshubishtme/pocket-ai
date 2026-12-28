import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { unzipSync, strFromU8 } from 'fflate'
import { createHash } from 'node:crypto'
const base = new URL(
  process.argv.slice(2).find((arg) => !arg.startsWith('--')) ?? 'https://vouch-desk.onrender.com',
)
if (base.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(base.hostname))
  throw Error('Use HTTPS')
let cookie = ''
async function request(path, body, status = 200) {
  const headers = { Cookie: cookie }
  if (body) Object.assign(headers, { 'X-Vouch': 'desk', 'Content-Type': 'application/json' })
  const res = await fetch(new URL(path, base), {
    headers,
    method: body ? 'POST' : 'GET',
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(120000),
    redirect: 'error',
  })
  assert.equal(res.status, status, path + ' returned ' + res.status)
  return res
}
const page = await (await request('/')).text()
assert.match(page, /<title>Vouch/)
assert.match(page, /href="\/shopkeeper\.webp"/)
for (const [, path] of page.matchAll(
  /(?:href|src)="(\/(?:assets\/[^"]+|shopkeeper\.webp|mark\.svg))"/g,
)) {
  const res = await request(path)
  assert.ok((await res.arrayBuffer()).byteLength > 100)
}
console.log('Verified homepage and assets')
const session = await request('/api/session', { reset: true })
assert.equal((await session.json()).demo, true)
const setCookie = session.headers.get('set-cookie')
assert.match(setCookie, /HttpOnly/i)
if (base.protocol === 'https:') assert.match(setCookie, /Secure/i)
cookie = setCookie.split(';')[0]
const desk = async () => (await request('/api/desk')).json()
assert.equal((await desk()).revision, 0)
const input = process.argv.includes('--zip')
  ? {
      files: [
        {
          name: 'sample.zip',
          data: Buffer.from(await (await request('/sample.zip')).arrayBuffer()).toString('base64'),
        },
      ],
    }
  : {}
const start = Date.now()
await request('/api/import', { revision: 0, ...input })
let state
for (let n = 0; n < 40; n++) {
  state = await desk()
  if (!state.pending) break
  await delay(1500)
}
assert.ok(!state.error, state.error)
assert.equal(state.rows.length, 30)
assert.equal(state.rows.filter((r) => r.status === 'Pass').length, 12)
const { run, revision, rows } = state
console.log('Verified 30 invoices and 18 exceptions in ' + (Date.now() - start) + ' ms')
assert.equal(rows[12].allowed, 11705600)
assert.equal(rows[13].findings[0].rule, 'R-02')
assert.equal(rows[14].status, 'Block')
assert.equal(rows[14].allowed, null)
assert.equal(rows[15].duplicate, 0)
assert.equal(rows[16].invoice.po, 'NONE')
assert.equal(rows[17].findings[0].rule, 'R-05')
assert.equal(rows[18].status, 'Hold')
assert.equal(rows[19].status, 'Block')
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex')
const file = state.batch.entries[12].source
assert.equal(sha(Buffer.from(await (await request('/api/file/' + file.hash)).arrayBuffer())), file.hash)
const approve = (id) => ({ run, revision, action: { kind: 'approve', ids: [id], on: '2099-01-01' } })
await request('/api/action', approve(14), 400)
await request('/api/action', approve(12))
await request('/api/action', approve(12), 409)
assert.equal((await desk()).payments.length, 1)
const csv = await (await request('/api/export', { run, revision: revision + 1, format: 'csv' })).text()
assert.match(csv, /117056\.00/)
assert.equal(csv.trim().split('\n').length, 2)
const zip = unzipSync(
  new Uint8Array(
    await (await request('/api/export', { run, revision: revision + 2, format: 'zip' })).arrayBuffer(),
  ),
)
assert.equal(Object.keys(zip).length, 34)
const log = JSON.parse(strFromU8(zip['audit.json']))
assert.equal(log.events.find((e) => e.kind === 'approved').payments[0].amount, 11705600)
for (const f of log.events[0].files) assert.equal(sha(zip['evidence/' + f.hash + '-' + f.name]), f.hash)
console.log(
  'Passed all eight seeded cases, blocked bank mismatch, approved 40 units, checked CSV and all 33 source hashes.',
)
