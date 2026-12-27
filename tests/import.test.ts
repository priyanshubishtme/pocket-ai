import { it, expect, beforeAll } from 'vitest'
import { verify } from '../shared/verify'
import { defaults } from '../shared/model'
import { exampleBatch } from '../server/fixtures'
beforeAll(() => {
  process.env.SQLITE_PATH = ':memory:'
  delete process.env.DATABASE_URL
  delete process.env.S3_BUCKET
})
it('reads all the invoices and references from the actual sample ZIP', async () => {
  const { init, load, digest, query } = await import('../server/store')
  const { seed, ingest, storeFiles } = await import('../server/import')
  await init()
  const files = await storeFiles([{ name: 'demo.zip', data: seed }], true)
  expect(files).toHaveLength(33)
  const batch = await ingest(files)
  const demo = exampleBatch()
  expect(batch.records).toEqual(demo.records)
  expect(batch.entries.map((e) => e.reading)).toEqual(demo.entries.map((e) => e.reading))
  expect(verify(batch, defaults).filter((r) => r.status === 'Pass')).toHaveLength(12)
  expect(digest(await load(files[0].hash))).toBe(files[0].hash)
  await expect(
    storeFiles([{ name: 'random.pdf', data: Buffer.from('%PDF-untrusted') }], true),
  ).rejects.toThrow('original sample')
  await expect(
    query('UPDATE vouch_files SET content=$1 WHERE hash=$2', Buffer.from('changed'), files[0].hash),
  ).rejects.toThrow('append only')
}, 20000)
