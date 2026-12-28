import { z } from 'zod'
import { extraction, type Reading } from './model'

const field = z.string().trim().max(160)
const line = z.strictObject({ description: field, qty: field, rate: field, amount: field })
const tax = z.strictObject({ head: field, rate: field, amount: field })
export const reviewSchema = z.strictObject({
  supplier: field,
  number: field,
  date: field,
  due: field,
  gstin: field,
  po: field,
  subtotal: field,
  tax: field,
  total: field,
  rounding: field,
  account: field,
  ifsc: field,
  lines: line.array().min(1).max(100),
  taxes: tax.array().min(1).max(3),
})
export type Review = z.infer<typeof reviewSchema>

// Keep the exact date in the editable review. Convert day-first numeric dates only at submission.
export function billDate(s: string) {
  const match = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(s)
  return match ? [match[3], match[2].padStart(2, '0'), match[1].padStart(2, '0')].join('-') : s
}
export function decimal(s: string) {
  const simple = s.trim()
  return /^-?(?:\d+|\d{1,3}(?:,\d{2,3})*,\d{3})(?:\.\d+)?$/.test(simple)
    ? Number(simple.replaceAll(',', ''))
    : null
}

// Human review is a separate source. No client-provided confidence, location or decision is trusted.
export function reviewedFields(review: Review) {
  const issues: string[] = []
  function box<T>(value: unknown, schema: { shape: { v: z.ZodType<T> } }, label: string) {
    const parsed = schema.shape.v.safeParse(value)
    const valid = parsed.success && value !== null && value !== ''
    if (!valid) issues.push(label)
    return { v: valid ? parsed.data : null, c: valid ? 1 : 0, at: 'reviewed' }
  }
  const h = extraction.shape
  const item = h.lines.element.shape
  const gst = h.taxes.element.shape
  const reading = {
    vendor: box(review.supplier, h.vendor, 'supplier'),
    number: box(review.number, h.number, 'bill number'),
    date: box(billDate(review.date), h.date, 'bill date'),
    due: box(billDate(review.due), h.due, 'due date'),
    gstin: box(review.gstin.toUpperCase(), h.gstin, '15-character GSTIN'),
    po: box(review.po, h.po, 'purchase order'),
    account: box(review.account, h.account, 'account number (6–24 digits)'),
    ifsc: box(review.ifsc.toUpperCase(), h.ifsc, 'IFSC'),
    rounding: box(decimal(review.rounding), h.rounding, 'rounding (−0.50 to 0.50)'),
    total: box(decimal(review.total), h.total, 'total'),
    lines: review.lines.map((l, i) => ({
      description: box(l.description, item.description, 'item ' + (i + 1) + ' description'),
      qty: box(decimal(l.qty), item.qty, 'item ' + (i + 1) + ' quantity'),
      rate: box(decimal(l.rate), item.rate, 'item ' + (i + 1) + ' unit price'),
      amount: box(decimal(l.amount), item.amount, 'item ' + (i + 1) + ' amount'),
    })),
    taxes: review.taxes.map((t, i) => ({
      head: box(t.head, gst.head, 'tax ' + (i + 1) + ' type'),
      rate: box(decimal(t.rate), gst.rate, 'tax ' + (i + 1) + ' rate'),
      amount: box(decimal(t.amount), gst.amount, 'tax ' + (i + 1) + ' amount'),
    })),
  } satisfies Reading
  return { reading, issues }
}
