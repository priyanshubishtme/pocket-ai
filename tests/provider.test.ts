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
