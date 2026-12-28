import { parse } from 'csv-parse/sync'
import { invoiceSchema } from '../shared/model'
import { labelled } from './fixtures'
import { InputError } from './extract'

export function readBills(bytes: Buffer) {
  const columns =
    'vendor,gstin,number,date,due,po,account,ifsc,description,qty,rate,amount,igstRate,igstAmount,rounding,total'
  let rows: Record<string, string>[]
  try {
    rows = parse(bytes, {
      bom: true,
      trim: true,
      max_record_size: 4096,
      to: 65,
      columns: (keys: string[]) => {
        if ([...keys].sort().join(',') !== columns.split(',').sort().join(',')) throw Error()
        return keys
      },
    })
  } catch {
    throw new InputError('Check invoices.csv against the template. Keep every column.')
  }
  if (!rows.length || rows.length > 63) throw new InputError('Use 1–63 bills per invoices.csv file.')
  return rows.map((r, i) => {
    const number = (key: string) => (/^-?\d+(\.\d+)?$/.test(r[key]) ? Number(r[key]) : NaN)
    const { vendor, gstin, number: id, date, due, po, account, ifsc, description } = r
    const invoice = invoiceSchema.safeParse({
      vendor,
      gstin,
      number: id,
      date,
      due,
      po,
      account,
      ifsc,
      rounding: number('rounding'),
      total: number('total'),
      lines: [{ description, qty: number('qty'), amount: number('amount'), rate: number('rate') }],
      taxes: [{ head: 'IGST', rate: number('igstRate'), amount: number('igstAmount') }],
    })
    if (!invoice.success) {
      const detail = invoice.error.issues[0].path.join('.')
      throw new InputError(
        'Check ' +
          detail +
          ' in invoices.csv row ' +
          (i + 2) +
          '. Use YYYY-MM-DD for dates and plain numbers for amounts.',
      )
    }
    if (due < date)
      throw new InputError('The due date precedes the bill date in invoices.csv row ' + (i + 2) + '.')
    return labelled(invoice.data)
  })
}
