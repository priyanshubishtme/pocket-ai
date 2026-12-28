import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { readBills } from '../server/bills'
import { it, expect } from 'vitest'
import { unzipSync } from 'fflate'
process.env.SQLITE_PATH = ':memory:'
if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL
else delete process.env.DATABASE_URL
delete process.env.S3_BUCKET
const { init } = await import('../server/store')
const { processNext } = await import('../server/desk')
const { api } = await import('../server/api')
it('runs the demo through HTTP with desk isolation and guarded downloads', async () => {
  await init()
  const app = await api()
  let cookie = ''
  async function post(url: string, payload: object) {
    return app.inject({
      method: 'POST',
      url: '/api/' + url,
      headers: { 'x-vouch': 'desk', cookie },
      payload,
    })
  }
  cookie = (await post('session', {})).headers['set-cookie']!.toString().split(';')[0]
  expect((await post('import', { revision: 0 })).statusCode).toBe(200)
  expect(await processNext()).toBe(true)
  const get = async (url = 'desk') => app.inject({ url: '/api/' + url, headers: { cookie } })
  const { rows, batch, revision, run } = (await get()).json()
  expect(rows).toHaveLength(30)
  expect(revision).toBe(2)
  const decide = (n: number) =>
    post('action', { revision, run, action: { kind: 'approve', ids: [n], on: '2099-10-24' } })
  expect((await decide(14)).statusCode).toBe(400)
  expect((await decide(12)).statusCode).toBe(200)
  expect((await decide(0)).statusCode).toBe(409)
  expect((await post('export', { revision: 3, run, format: 'csv' })).body).toContain('117056.00')
  const zip = await post('export', { revision: 4, run, format: 'zip' })
  expect(Object.keys(unzipSync(zip.rawPayload))).toHaveLength(34)
  const path = 'file/' + batch.entries[0].source.hash
  expect((await get(path)).statusCode).toBe(200)
  expect((await post('import', { revision: 5 })).statusCode).toBe(200)
  await processNext()
  const next = (await get()).json()
  expect(next.rows[12].status).toBe('Block')
  expect(
    (await post('action', { revision: next.revision, run, action: { kind: 'return', id: 1 } }))
      .statusCode,
  ).toBe(409)
  expect((await post('export', { revision: next.revision, run, format: 'csv' })).body).toContain(
    '117056.00',
  )
  cookie = (await post('session', { reset: true })).headers['set-cookie']!.toString().split(';')[0]
  expect((await get(path)).statusCode).toBe(400)
  await app.close()
}, 20000)
it('checks spreadsheet dates and keeps signed-in runs separate across logout and login', async () => {
  await init()
  const app = await api()
  const username = 'test' + randomUUID().slice(0, 8)
  const password = randomUUID()
  let cookie = ''
  const post = (url: string, payload: object) =>
    app.inject({ method: 'POST', url: '/api/' + url, headers: { 'x-vouch': 'desk', cookie }, payload })
  const desk = () => app.inject({ url: '/api/desk', headers: { cookie } })
  const account = async (mode: string, user = username) => {
    const result = await post('account', { username: user, password, mode })
    expect(result.statusCode).toBe(200)
    cookie = String(result.headers['set-cookie']).split(';')[0]
  }
  await account('signup')
  expect((await desk()).json().member).toBe(true)
  expect((await post('account', { username, password, mode: 'signup' })).statusCode).toBe(400)
  const archive = readFileSync('public/spreadsheets.zip')
  const bills = Buffer.from(unzipSync(archive)['invoices.csv']).toString()
  expect(() => readBills(Buffer.from(bills.replace('2026-12-08', '08/12/2026')))).toThrow('row 2')
  expect(() => readBills(Buffer.from(bills.replace('2026-12-28', '2025-12-28')))).toThrow('due date')
  expect(
    (
      await post('import', {
        revision: 0,
        files: [{ name: 'sheets.zip', data: archive.toString('base64') }],
      })
    ).statusCode,
  ).toBe(200)
  await processNext()
  const state = (await desk()).json()
  expect(state.rows.map((r: { status: string }) => r.status)).toEqual(['Review', 'Pass'])
  expect(state.rows[0].invoice.date).toBe('2026-12-08')
  expect(state.rows[0].invoice.due).toBe('2026-12-28')
  await post('session', { reset: true })
  expect((await desk()).statusCode).toBe(400)
  expect((await post('account', { username, password: randomUUID(), mode: 'signin' })).statusCode).toBe(
    400,
  )
  await account('signup', username + 'b')
  expect((await desk()).json().rows).toHaveLength(0)
  await account('signin')
  expect((await desk()).json().run).toBe(state.run)
  await app.close()
}, 30000)
it('saves personal browser readings, validates records, and checks prior payments without a model', async () => {
  await init()
  const app = await api()
  const username = 'free' + randomUUID().slice(0, 8)
  const password = randomUUID()
  let cookie = ''
  let remoteAddress = '127.0.0.1'
  const post = (url: string, payload: object) =>
    app.inject({
      remoteAddress,
      method: 'POST',
      url: '/api/' + url,
      headers: { 'x-vouch': 'desk', cookie },
      payload,
    })
  const desk = async (suffix = '') =>
    (await app.inject({ url: '/api/desk' + suffix, headers: { cookie } })).json()
  const bill = { name: 'photo.jpg', data: Buffer.from([255, 216, 255, 1, 2, 3]).toString('base64') }
  const review = {
    supplier: 'Hill Produce',
    number: 'HP-002',
    date: '09/12/2026',
    due: '2026-12-31',
    po: 'PO-102',
    account: '000090004471',
    gstin: '07ABCDE1000F1Z5',
    ifsc: 'DEMO0000145',
    rounding: '0',
    total: '1180',
    subtotal: '1000',
    tax: '180',
    lines: [{ description: 'Apple crate', qty: '10', rate: '100', amount: '1000' }],
    taxes: [{ head: 'IGST', rate: '18', amount: '180' }],
  }
  const archive = unzipSync(readFileSync('public/spreadsheets.zip'))
  const records = ['suppliers.csv', 'orders.csv', 'debits.csv'].map((name) => ({
    name,
    data: Buffer.from(archive[name]).toString('base64'),
  }))
  const data = { revision: 0, username, confirmed: true, bills: [{ file: bill, review }], records }
  const submit = (extra: object) => post('review', { ...data, ...extra })
  cookie = String((await post('session', {})).headers['set-cookie']).split(';')[0]
  expect((await submit({})).statusCode).toBe(400)
  const login = async (mode: string) => {
    cookie = String((await post('account', { mode, username, password })).headers['set-cookie']).split(
      ';',
    )[0]
  }
  await login('signup')
  expect((await submit({ confirmed: false })).statusCode).toBe(400)
  expect((await submit({ username: 'someoneelse' })).statusCode).toBe(409)
  expect((await submit({ records: records.slice(1) })).statusCode).toBe(400)
  expect((await submit({ records: records.map((r) => ({ ...r, data: 'eA==' })) })).statusCode).toBe(400)
  const partial = [{ file: bill, review: { ...review, account: '' } }]
  expect((await submit({ bills: partial })).statusCode).toBe(400)
  expect((await submit({ bills: partial, records: [] })).statusCode).toBe(200)
  const held = await desk()
  expect(held.rows[0]).toMatchObject({ status: 'Hold', allowed: null })
  expect(held.batch.entries[0].review.date).toBe('09/12/2026')
  const approve = (state: typeof held) =>
    post('action', {
      revision: state.revision,
      run: state.run,
      action: { kind: 'approve', ids: [0], on: '2099-01-01' },
    })
  expect((await approve(held)).statusCode).toBe(400)
  expect((await submit({})).statusCode).toBe(409)
  expect(
    (await submit({ revision: 1, bills: [{ file: bill, review: { ...review, account: '1234567' } }] }))
      .statusCode,
  ).toBe(200)
  const blocked = await desk()
  expect(blocked.rows[0].findings[0].rule).toBe('R-08')
  expect((await approve(blocked)).statusCode).toBe(400)
  expect((await submit({ revision: 2 })).statusCode).toBe(200)
  const clean = await desk()
  expect(clean.rows[0]).toMatchObject({
    status: 'Pass',
    allowed: 118000,
    invoice: { date: '2026-12-09' },
  })
  expect((await approve(clean)).statusCode).toBe(200)
  await post('session', { reset: true })
  remoteAddress = '127.0.0.2'
  await login('signin')
  expect((await desk()).payments[0].invoice).toBe('HP-002')
  expect((await submit({ revision: 4 })).statusCode).toBe(200)
  const duplicate = await desk()
  expect(duplicate.rows[0].findings[0].rule).toBe('R-06')
  expect(duplicate.summaries).toHaveLength(4)
  expect((await desk('?run=' + held.run)).batch.entries[0].review.account).toBe('')
  const zip = await post('export', { revision: 5, format: 'zip', run: clean.run })
  expect(Object.keys(unzipSync(zip.rawPayload))).toHaveLength(5)
  await app.close()
}, 30000)
