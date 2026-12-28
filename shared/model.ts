import type { Review } from './review'
import { z } from 'zod'

const text = z.string().trim().min(1).max(160)
const money = z.number().min(0).max(1e10).multipleOf(0.01)
const rate = z.number().min(0).max(100).multipleOf(0.01)
const qty = z.number().min(0).max(1e6).multipleOf(0.001)
const gstin = z.string().regex(/^[0-9A-Z]{15}$/)
const bank = {
  account: z.string().regex(/^\d{6,24}$/),
  ifsc: z.string().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/),
}
export const policySchema = z.strictObject({
  price: rate,
  tax: money.max(100),
  noPO: money,
  approver: text,
})
export type Policy = z.infer<typeof policySchema>
export const defaults: Policy = { price: 2, tax: 1, noPO: 10000, approver: 'Meera Shah' }

const header = {
  vendor: text,
  gstin,
  number: text,
  date: z.iso.date(),
  due: z.iso.date(),
  po: text,
  ...bank,
  total: money.positive(),
  rounding: z.number().min(-0.5).max(0.5).multipleOf(0.01),
}
const item = { description: text, qty: qty.positive(), rate: money, amount: money }
const tax = { head: z.enum(['IGST', 'CGST', 'SGST']), rate, amount: money }
export const invoiceSchema = z.strictObject({
  ...header,
  lines: z.array(z.strictObject(item)).min(1).max(100),
  taxes: z.array(z.strictObject(tax)).min(1).max(3),
})
export type Invoice = z.infer<typeof invoiceSchema>
const field = <T extends z.ZodType>(v: T) =>
  z.strictObject({
    v: v.nullable(),
    c: z.number().min(0).max(1),
    at: z.string().regex(/^p[1-9]\d*:b[1-9]\d*$/),
  })
function wrap<T extends Record<string, z.ZodType>>(shape: T) {
  return Object.fromEntries(Object.entries(shape).map(([k, v]) => [k, field(v)])) as {
    [K in keyof T]: ReturnType<typeof field<T[K]>>
  }
}
export const extraction = z.strictObject({
  ...wrap(header),
  lines: z.array(z.strictObject(wrap(item))).max(100),
  taxes: z.array(z.strictObject(wrap(tax))).max(3),
})
export type Reading = z.infer<typeof extraction>
export const orderSchema = z.strictObject({
  gstin,
  po: text,
  description: text,
  open: qty,
  rate: money,
  receipt: z.string().max(128),
})
export const supplierSchema = z.strictObject({ gstin, vendor: text, ...bank, phone: text })
export const debitSchema = z.strictObject({ gstin, number: text, total: money, date: z.iso.date() })
export type Records = {
  orders: z.infer<typeof orderSchema>[]
  suppliers: z.infer<typeof supplierSchema>[]
  debits: z.infer<typeof debitSchema>[]
}
export type Source = { name: string; hash: string; type: string }
export type Entry = { source: Source; reading: Reading; review?: Review }
export type Finding = {
  rule: string
  status: 'Review' | 'Hold' | 'Block'
  title: string
  observed: string
  expected: string
  action?: string
}
export type Result = {
  matched?: {
    open: number
    qty: number
    rate: number
    eligible: number
    orderRow: number
    receipt: string
  }[]
  eligibleTaxes?: number[]
  id: number
  status: Finding['status'] | 'Pass'
  findings: Finding[]
  computed: number | null
  allowed: number | null
  duplicate?: number
  invoice?: Invoice
}
export type Batch = {
  extractionOnly?: boolean
  entries: Entry[]
  references: Source[]
  records: Records
}
export const paise = (n: number) => Math.round(n * 100)
export const inr = (n: number) =>
  '₹' +
  (n / 100).toLocaleString('en-IN', { minimumFractionDigits: n % 100 ? 2 : 0, maximumFractionDigits: 2 })
export const rupees = (n: number) => inr(paise(n))
