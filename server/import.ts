import { readFileSync } from 'node:fs'
import { unzipSync } from 'fflate'
import { parse } from 'csv-parse/sync'
import {
  orderSchema,
  supplierSchema,
  debitSchema,
  extraction,
  type Source,
  type Batch,
} from '../shared/model'
import { readBills } from './bills'
import { digest, load, save, query } from './store'
import { configured, gateway, template, InputError } from './extract'

export const seed = readFileSync('public/sample.zip')
const known = new Set(Object.values(unzipSync(seed)).map(digest))
const LIMIT = 20 * 1024 * 1024
const types: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  csv: 'text/csv',
}
export type Upload = { name: string; data: Buffer }
export async function storeFiles(input: Upload[], demo: boolean, member = false, reviewed = false) {
  if (reviewed && (!member || demo || input.some((f) => /\.zip$/i.test(f.name))))
    throw new InputError('Choose individual bills and CSV records.')
  const files: Upload[] = []
  let size = 0
  function check(n: number) {
    size += n
    if (size > LIMIT) throw new InputError('Choose up to 20 MB per run, including unzipped files.')
  }
  for (const file of input) {
    if (/\.zip$/i.test(file.name)) {
      let index = 0
      try {
        const zip = unzipSync(file.data, {
          filter: (f) => {
            if (f.name.endsWith('/') || f.name.startsWith('__MACOSX/')) return false
            if (++index > 64) throw new Error()
            check(f.originalSize)
            return true
          },
        })
        for (const [name, bytes] of Object.entries(zip)) files.push({ name, data: Buffer.from(bytes) })
      } catch {
        throw new InputError('Use an unencrypted ZIP with up to 64 files and 20 MB uncompressed.')
      }
    } else {
      check(file.data.length)
      files.push(file)
    }
  }
  if (!files.length || files.length > 64 || files.reduce((n, f) => n + f.data.length, 0) > LIMIT)
    throw new InputError('Use 1–64 files, up to 20 MB in total.')
  if (member && files.every((f) => /\.csv$/i.test(f.name))) {
    const required = ['debits.csv', 'invoices.csv', 'orders.csv', 'suppliers.csv']
    const names = files.map((f) => f.name.split(/[\\/]/).pop()!.toLowerCase())
    if ([...names].sort().join(',') !== required.join(',') || size > 2 * 1024 * 1024)
      throw new InputError(
        'Upload invoices.csv, orders.csv, suppliers.csv and debits.csv together (2 MB max). Use the sample desk for the sample ZIP.',
      )
    readBills(files[names.indexOf('invoices.csv')].data)
  }
  if (member && files.some((f) => !/\.csv$/i.test(f.name))) {
    const docs = files.filter((f) => !/\.csv$/i.test(f.name))
    if (docs.some((f) => !/[.](pdf|jpe?g|png)$/i.test(f.name)))
      throw new InputError('Choose PDF, JPG or PNG bills.')
    const references = files
      .filter((f) => /\.csv$/i.test(f.name))
      .map((f) => f.name.split(/[\\/]/).pop()!.toLowerCase())
      .sort()
    if (references.length && references.join(',') !== 'debits.csv,orders.csv,suppliers.csv')
      throw new InputError(
        'Upload bills alone, or include orders.csv, suppliers.csv and debits.csv together.',
      )
    if (!reviewed && !configured() && docs.some((f) => !known.has(digest(f.data))))
      throw new InputError(
        'AI extraction is not connected yet. Try the sample PDF or upload spreadsheets.',
      )
  }
  const sources: Source[] = []
  for (const f of files) {
    const name = f.name
      .split(/[\\/]/)
      .pop()!
      .replace(/[^\w .()-]/g, '_')
      .slice(-120)
    const type = types[name.split('.').pop()!.toLowerCase()]
    if (!type || !Object.hasOwn(types, name.split('.').pop()!.toLowerCase()) || !f.data.length)
      throw new InputError('Unsupported or empty file. Use PDF, JPG, PNG or CSV.')
    const signatures: Record<string, number[]> = {
      'application/pdf': [37, 80, 68, 70, 45],
      'image/jpeg': [255, 216, 255],
      'image/png': [137, 80, 78, 71, 13, 10, 26, 10],
    }
    if (signatures[type]?.some((v, i) => v !== f.data[i]))
      throw new InputError('The contents of ' + name + ' do not match its file type.')
    if (demo && !known.has(digest(f.data)))
      throw new InputError(
        'Use the original sample files in the demo. Private desks accept other files.',
      )
    if (!demo && !member && known.has(digest(f.data)))
      throw new InputError('Keep sample files in the demo desk.')
    sources.push({ name, type, hash: digest(f.data) })
  }
  for (const file of files) await save(file.data)
  if (reviewed) return sources
  return sources.sort((a, b) => a.name.localeCompare(b.name))
}
async function readInvoice(file: Source) {
  const hash = file.hash
  const [cached] = await query('SELECT payload FROM vouch_readings WHERE hash=$1', hash)
  if (cached) return extraction.parse(JSON.parse(String(cached.payload)))
  const bytes = await load(hash)
  const reading = known.has(hash) ? await template(bytes) : await gateway(file, bytes)
  await query(
    'INSERT INTO vouch_readings VALUES ($1,$2) ON CONFLICT DO NOTHING',
    hash,
    JSON.stringify(reading),
  )
  return reading
}
export function readReference(batch: Batch, f: Source, data: Buffer) {
  const name = f.name.toLowerCase()
  if (
    !['orders.csv', 'suppliers.csv', 'debits.csv'].includes(name) ||
    batch.references.some((r) => r.name.toLowerCase() === name)
  )
    throw new InputError('Include one each of orders.csv, suppliers.csv and debits.csv.')
  try {
    const schema =
      name === 'orders.csv' ? orderSchema : name === 'suppliers.csv' ? supplierSchema : debitSchema
    let validHeader = false
    const rows = parse(data, {
      columns: (headers: string[]) => {
        validHeader = [...headers].sort().join(',') === Object.keys(schema.shape).sort().join(',')
        if (!validHeader) throw new Error()
        return headers
      },
      skip_empty_lines: true,
      trim: true,
      bom: true,
      cast: (v, ctx) =>
        !ctx.header && ['rate', 'open', 'total'].includes(String(ctx.column)) && /^\d+(\.\d+)?$/.test(v)
          ? Number(v)
          : v,
      max_record_size: 4096,
      to: 10001,
    })
    if (!validHeader || rows.length > 10000) throw new Error()
    if (name === 'orders.csv') batch.records.orders = orderSchema.array().parse(rows)
    if (name === 'suppliers.csv') batch.records.suppliers = supplierSchema.array().min(1).parse(rows)
    if (name === 'debits.csv') {
      const parsed = debitSchema.array().safeParse(rows)
      if (!parsed.success) {
        const [row, column] = parsed.error.issues[0].path
        throw new InputError(
          'Check ' +
            String(column) +
            ' in debits.csv row ' +
            (Number(row) + 2) +
            '. Use YYYY-MM-DD for the debit date.',
        )
      }
      batch.records.debits = parsed.data
    }
  } catch (error) {
    if (error instanceof InputError) throw error
    throw new InputError('Check the columns and values in ' + name + ' against the sample CSV.')
  }
}
export async function ingest(files: Source[], allowStandalone = false) {
  const batch: Batch = {
    entries: [],
    references: [],
    records: { orders: [], suppliers: [], debits: [] },
  }
  const structured = files.find((f) => f.name.toLowerCase() === 'invoices.csv')
  if (structured && (files.length !== 4 || files.some((f) => f.type !== 'text/csv')))
    throw new InputError('Use only the four CSV files for a spreadsheet run.')
  for (const f of files.filter((f) => f.type === 'text/csv' && f !== structured)) {
    readReference(batch, f, await load(f.hash))
    batch.references.push(f)
  }
  if (allowStandalone && !structured && batch.references.length === 0) batch.extractionOnly = true
  else if (batch.references.length !== 3)
    throw new InputError('Include orders.csv, suppliers.csv and debits.csv with the invoices.')
  if (structured) {
    batch.entries = readBills(await load(structured.hash)).map((reading) => ({
      source: structured,
      reading,
    }))
  }
  for (const source of files.filter((f) => f.type !== 'text/csv'))
    batch.entries.push({ source, reading: await readInvoice(source) })
  if (!batch.entries.length) throw new InputError('Add at least one invoice.')
  return batch
}
