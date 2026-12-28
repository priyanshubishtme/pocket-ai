import { z } from 'zod'
import { reviewSchema, reviewedFields } from '../shared/review'
import type { Batch } from '../shared/model'
import { Conflict, events, saveReview, type User } from './desk'
import { InputError } from './extract'
import { readReference, storeFiles } from './import'
import { digest } from './store'

const file = z.strictObject({ name: z.string().min(1).max(256), data: z.string().min(1) })
const request = z.strictObject({
  revision: z.number().int().nonnegative(),
  username: z.string(),
  confirmed: z.literal(true),
  bills: z
    .array(z.strictObject({ file, review: reviewSchema }))
    .min(1)
    .max(64),
  records: z.array(file).max(3),
})

export async function submitReview(user: User, body: unknown) {
  if (!user.member || user.demo) throw new InputError('Sign in to your personal account to save bills.')
  const { revision, username, bills, records } = request.parse(body)
  if (username !== user.by || revision !== (await events(user.desk)).length)
    throw new Conflict('Your desk changed. Check your account and current run before saving.')
  if (bills.some((b) => !/\.(pdf|png|jpe?g)$/i.test(b.file.name)))
    throw new InputError('Select PDF, JPG or PNG bills.')
  if (
    records.length &&
    records
      .map((f) => f.name.toLowerCase())
      .sort()
      .join() !== 'debits.csv,orders.csv,suppliers.csv'
  )
    throw new InputError('Include orders.csv, suppliers.csv and debits.csv together.')
  const batch: Batch = {
    entries: [],
    references: [],
    records: { orders: [], suppliers: [], debits: [] },
    extractionOnly: !records.length,
  }
  const decode = (f: z.infer<typeof file>) => ({ name: f.name, data: Buffer.from(f.data, 'base64') })
  const readings = bills.map(({ file, review }) => {
    const { reading, issues } = reviewedFields(review)
    if (records.length && issues.length)
      throw new InputError(file.name + ' — check ' + issues.join(', ') + '.')
    return reading
  })
  const refs = records.map(decode)
  for (const f of refs) {
    const source = { name: f.name, type: 'text/csv', hash: digest(f.data) }
    readReference(batch, source, f.data)
    batch.references.push(source)
  }
  // Keep each review bound to its original upload order, even when two scans have identical bytes.
  const files = await storeFiles([...bills.map((b) => decode(b.file)), ...refs], false, true, true)
  batch.entries = bills.map(({ review }, i) => ({ review, source: files[i], reading: readings[i] }))
  return saveReview(user, revision, files, batch)
}
