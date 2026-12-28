import { readFileSync } from 'node:fs'
import { expect, it, vi, afterEach } from 'vitest'
import { exampleBatch } from '../server/fixtures'
import { defaults } from '../shared/model'
import { verify } from '../shared/verify'
import { gateway } from '../server/extract'
import { randomUUID } from 'node:crypto'

process.env.SQLITE_PATH = ':memory:'
delete process.env.DATABASE_URL
delete process.env.S3_BUCKET
const reviewer = randomUUID()
process.env.DESKS_JSON = JSON.stringify([{ desk: 'test', by: 'Priya', key: reviewer }])
const { api } = await import('../server/api')
const { init, save } = await import('../server/store')
const { ingest, storeFiles, seed } = await import('../server/import')
const { reading, source } = exampleBatch().entries[0]

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})
function mockGateway(fields: unknown) {
  vi.stubEnv('MODEL_URL', 'https://example.invalid/fields')
  vi.stubEnv('MODEL_KEY', 'dummy')
  vi.stubEnv('MODEL_NAME', 'test')
  const provider = vi.fn(async (_url: string, _config: RequestInit) =>
    Response.json({ choices: [{ message: { content: JSON.stringify(fields) } }] }),
  )
  vi.stubGlobal('fetch', provider)
  return provider
}
it('accepts image and PDF inputs but rejects model-proposed decisions', async () => {
  const provider = mockGateway({ ...reading, approve: true })
  for (const type of ['application/pdf', 'image/png']) {
    await expect(gateway({ ...source, type }, Buffer.from('invoice'))).rejects.toThrow('Invalid fields')
  }
  const requests = provider.mock.calls.map(([_, params]) => JSON.parse(String(params.body)))
  expect(requests.map((r) => r.messages[1].content[0].type)).toEqual(['file', 'image_url'])
  expect(requests[0].response_format.json_schema.schema.additionalProperties).toBe(false)
})
it('holds an unreadable photo and uses the cached reading for identical bytes', async () => {
  await init()
  const provider = mockGateway({ ...reading, total: { v: null, c: 0, at: 'p1:b4' } })
  const refs = (await storeFiles([{ name: 'sample.zip', data: seed }], true)).filter(
    (f) => f.type === 'text/csv',
  )
  const image = { name: 'photo.jpg', type: 'image/jpeg', hash: await save(Buffer.from('test-image')) }
  const batch = await ingest([...refs, image, image])
  expect(provider).toHaveBeenCalledTimes(1)
  expect(verify(batch, defaults)[0]).toMatchObject({ status: 'Hold', allowed: null })
  const wrong = { name: 'debits.csv', type: 'text/csv', hash: await save(Buffer.from('wrong,columns')) }
  await expect(ingest([...refs.filter((f) => f.name !== wrong.name), wrong, image])).rejects.toThrow(
    'debits.csv',
  )
})
it('binds the private desk to a configured reviewer and rejects tampered sessions', async () => {
  await init()
  const app = await api()
  const login = (key: string) =>
    app.inject({ url: '/api/session', method: 'POST', headers: { 'x-vouch': 'desk' }, payload: { key } })
  expect((await login('unknown')).statusCode).toBe(400)
  const cookie = (await login(reviewer)).headers['set-cookie']!.toString().split(';')[0]
  const get = (cookie: string) => app.inject({ url: '/api/desk', headers: { cookie } })
  expect((await get(cookie)).json()).toMatchObject({ by: 'Priya', demo: false })
  vi.stubEnv('MODEL_KEY', '')
  const result = await app.inject({
    url: '/api/import',
    method: 'POST',
    headers: { 'x-vouch': 'desk', cookie },
    payload: { revision: 0, files: [{ name: 'test.pdf', data: 'dGVzdA==' }] },
  })
  expect(result.json().error).toMatch(/Connect the extraction provider/)
  expect((await get(cookie)).json().revision).toBe(0)
  expect((await get(cookie + '0')).statusCode).toBe(400)
  await app.close()
})
it('imports a signed-in sample without a key, then extracts PDF, JPEG and PNG bills without CSVs', async () => {
  const { processNext } = await import('../server/desk')
  await init()
  const app = await api()
  const headers = { 'x-vouch': 'desk', cookie: '' }
  const post = (url: string, payload: object) =>
    app.inject({ method: 'POST', url: '/api/' + url, headers, payload })
  const login = await post('account', {
    mode: 'signup',
    username: 'shop' + randomUUID().slice(0, 8),
    password: randomUUID(),
  })
  headers.cookie = String(login.headers['set-cookie']).split(';')[0]
  const get = async () => (await app.inject({ url: '/api/desk', headers })).json()
  vi.stubEnv('MODEL_KEY', '')
  const bills = [
    { name: 'supplier.pdf', data: Buffer.from('%PDF-1.7 mock').toString('base64') },
    { name: 'camera.jpeg', data: Buffer.from([255, 216, 255, 1, 2, 3]).toString('base64') },
    { name: 'photo.png', data: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1]).toString('base64') },
  ]
  expect((await post('import', { revision: 0, files: bills })).json().error).toMatch(/not connected/)
  expect((await get()).revision).toBe(0)
  const files = [
    { name: 'example.pdf', data: readFileSync('public/example-bill.pdf').toString('base64') },
  ]
  expect((await post('import', { revision: 0, files })).statusCode).toBe(200)
  await processNext()
  const sample = await get()
  expect(sample.batch.entries[0].reading.number.v).toBe('INV-2291')
  expect(sample.rows[0]).toMatchObject({ status: 'Hold', allowed: null })
  const provider = mockGateway(reading)
  vi.stubEnv('MODEL_URL', undefined)
  vi.stubEnv('MODEL_NAME', undefined)
  expect((await post('import', { revision: sample.revision, files: bills })).statusCode).toBe(200)
  await processNext()
  const d = await get()
  expect(d.batch.extractionOnly).toBe(true)
  expect(d.batch.entries).toHaveLength(3)
  expect(d.rows[0].invoice.number).toBe(reading.number.v)
  expect(d.rows[0].allowed).toBeNull()
  expect(
    (
      await post('action', {
        revision: d.revision,
        run: d.run,
        action: { kind: 'approve', ids: [0], on: '2099-10-01' },
      })
    ).statusCode,
  ).toBe(400)
  expect(provider).toHaveBeenCalledTimes(3)
  const requests = provider.mock.calls.map(([url, config]) => {
    expect(url).toBe('https://api.openai.com/v1/chat/completions')
    return JSON.parse(String(config.body))
  })
  expect(requests[0].model).toBe('gpt-5.4-mini')
  expect(requests.map((r) => r.messages[1].content[0].type)).toEqual(['image_url', 'image_url', 'file'])
  expect(requests[0].messages[1].content[0].image_url.url).toContain('data:image/jpeg;base64,')
  expect(requests[2].messages[1].content[0].file.file_data).toContain('data:application/pdf;base64,')
  await app.close()
}, 20000)
