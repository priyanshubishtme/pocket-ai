import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'
import { unzipSync } from 'fflate'

const port = '38171'
const env = {
  ...process.env,
  EXTERNAL_WORKER: 'true',
  PORT: port,
  DATABASE_URL: process.env.TEST_DATABASE_URL,
}
if (!env.DATABASE_URL) throw Error('Set TEST_DATABASE_URL to a disposable Postgres database')
delete env.S3_BUCKET
delete env.DESKS_JSON
const start = (...args) =>
  spawn(process.execPath, ['--import', 'tsx', ...args], { env, windowsHide: true, stdio: 'inherit' })
const web = start('server/index.ts', '--production')
const worker = start('server/worker.ts')
const url = 'http://127.0.0.1:' + port
let cookie = ''
async function request(path, body) {
  const headers = { 'X-Vouch': 'desk', Cookie: cookie }
  if (body) headers['Content-Type'] = 'application/json'
  const response = await fetch(url + path, {
    method: body ? 'POST' : 'GET',
    headers,
    body: body ? JSON.stringify(body) : undefined,
  })
  assert.equal(response.status, 200, path + ' ' + response.status)
  return response
}
try {
  for (let n = 0; n < 60; n++) {
    if (
      await fetch(url + '/api/health')
        .then((r) => r.ok)
        .catch(() => false)
    )
      break
    await sleep(250)
  }
  assert.match(await (await request('/')).text(), /Vouch/)
  assert.equal((await request('/meadow.webp')).headers.get('content-type'), 'image/webp')
  const session = await request('/api/session', {})
  cookie = session.headers.get('set-cookie').split(';')[0]
  const data = Buffer.from(await (await request('/sample.zip')).arrayBuffer()).toString('base64')
  await request('/api/import', { revision: 0, files: [{ name: 'sample.zip', data }] })
  let desk
  for (let n = 0; n < 60; n++) {
    desk = await (await request('/api/desk')).json()
    if (!desk.pending) break
    await sleep(400)
  }
  assert.equal(desk.rows.filter((r) => r.status === 'Pass').length, 12)
  assert.equal(desk.rows.length, 30)
  const { run, revision } = desk
  const ids = desk.rows.filter((r) => r.status === 'Pass').map((r) => r.id)
  await request('/api/action', { run, revision, action: { kind: 'approve', ids, on: '2099-01-01' } })
  const csv = await (await request('/api/export', { run, revision: revision + 1, format: 'csv' })).text()
  assert.equal(csv.trim().split('\n').length, 13)
  const zip = await (
    await request('/api/export', { run, revision: revision + 2, format: 'zip' })
  ).arrayBuffer()
  assert.equal(Object.keys(unzipSync(new Uint8Array(zip))).length, 34)
  console.log(
    'Production smoke test passed with separate web and worker processes, 12 payments and 33 originals.',
  )
} finally {
  web.kill()
  worker.kill()
}
