import { decimal } from './review'
import {
  inr,
  rupees,
  paise,
  invoiceSchema,
  type Batch,
  type Policy,
  type Reading,
  type Result,
  type Finding,
  type Invoice,
} from './model'

type Field = { v: unknown; c: number; at: string }
function unpack(record: Record<string, Field>, missing: string[]) {
  return Object.fromEntries(
    Object.entries(record).map(([key, f]) => {
      if (f.v === null || f.c < 0.85) missing.push(key + ' (' + f.at + ')')
      return [key, f.v]
    }),
  )
}
function read({ lines, taxes, ...header }: Reading, missing: string[]) {
  return invoiceSchema.safeParse({
    ...unpack(header, missing),
    lines: lines.map((l) => unpack(l, missing)),
    taxes: taxes.map((t) => unpack(t, missing)),
  })
}
const key = (...parts: (string | number)[]) =>
  JSON.stringify(parts.map((p) => String(p).trim().toUpperCase()))
// Round products once, half up, even when the intermediate exceeds Number precision.
function product(a: number, b: number, scale: number) {
  return Number((BigInt(a) * BigInt(b) + BigInt(scale / 2)) / BigInt(scale))
}
export const lineValue = (qty: number, rate: number) =>
  product(Math.round(qty * 1000), paise(rate), 1000)
export const taxValue = (base: number, percent: number) => product(base, paise(percent), 10000)
export function verify(batch: Batch, policy: Policy, previous: Invoice[] = []): Result[] {
  const { orders, suppliers, debits } = batch.records
  const seen = new Map<string, number>()
  const reserved = new Map<string, number>()
  for (const old of previous) seen.set(key(old.gstin, old.number, paise(old.total)), -1)
  return batch.entries.map(({ reading, review }, id): Result => {
    const findings: Finding[] = []
    const add = (
      rule: string,
      status: Finding['status'],
      title: string,
      observed: string,
      expected: string,
      action?: string,
    ) => findings.push({ rule, status, title, observed, expected, action })
    if (batch.extractionOnly)
      add(
        'Records',
        'Hold',
        'Bill imported for review',
        'Bill only',
        'Order, supplier and bank records',
        review
          ? 'Use “Continue review” to finish the bill and add all three records.'
          : 'To check this bill for payment, start a new run with the bill, orders.csv, suppliers.csv and debits.csv.',
      )
    const missing: string[] = []
    const parsed = read(reading, missing)
    if (!parsed.success || missing.length) {
      if (review)
        add(
          'Scan',
          'Hold',
          'Complete the reviewed details',
          missing.map((m) => m.split(' (')[0]).join(', ') || 'Incomplete values',
          'Complete bill, item, GST and bank details',
          'Open the saved review and compare missing values with the original.',
        )
      else
        add(
          'Scan',
          'Hold',
          'A clearer copy is needed',
          missing.join(', ') || 'Incomplete lines or taxes',
          'Readable fields with at least 85% confidence',
          'Ask the supplier for a complete, legible invoice.',
        )
      return { id, status: 'Hold', computed: null, allowed: null, findings }
    }
    const invoice = parsed.data
    if (invoice.due < invoice.date)
      add('Dates', 'Hold', 'Check the due date', invoice.due, 'On or after ' + invoice.date)
    const { lines, taxes, number, gstin, po, total } = invoice
    let base = 0,
      eligible = 0
    const usage = new Map<string, number>()
    const matched: NonNullable<Result['matched']> = []
    for (const l of lines) {
      const value = lineValue(l.qty, l.rate)
      base += value
      if (value !== paise(l.amount))
        add(
          'R-01',
          'Block',
          'Line amount is incorrect',
          l.description + ' · ' + rupees(l.amount),
          l.qty + ' × ' + rupees(l.rate) + ' = ' + inr(value),
        )
    }
    if (review) {
      const totals = [
        ['Subtotal', review.subtotal, base],
        ['GST', review.tax, taxes.reduce((sum, t) => sum + paise(t.amount), 0)],
      ] as const
      for (const [label, value, expected] of totals) {
        if (!value) continue
        const amount = decimal(value)
        if (
          amount === null ||
          !Number.isSafeInteger(Math.round(amount * 100)) ||
          amount < 0 ||
          Math.abs(amount * 100 - paise(amount)) > 0.0001 ||
          paise(amount) !== expected
        )
          add('R-03', 'Block', label + ' differs from the reviewed lines', value, inr(expected))
      }
    }
    const heads = taxes
      .map((t) => t.head)
      .sort()
      .join()
    if (heads !== 'IGST' && (heads !== 'CGST,SGST' || taxes[0].rate !== taxes[1].rate))
      add('R-02', 'Hold', 'Check the GST split', heads, 'IGST or equal CGST and SGST rates')
    let computed = base + paise(invoice.rounding)
    for (const t of taxes) {
      const tax = taxValue(base, t.rate)
      computed += tax
      const gap = Math.abs(tax - paise(t.amount))
      if (gap > paise(policy.tax))
        add(
          'R-02',
          'Review',
          t.head + ' differs by ' + inr(gap),
          rupees(t.amount),
          t.rate + '% of ' + inr(base) + ' = ' + inr(tax),
          'Request a corrected tax invoice.',
        )
    }
    if (computed !== paise(total))
      add('R-03', 'Block', 'Invoice total does not add up', rupees(total), inr(computed))
    const fingerprint = key(gstin, number, paise(total))
    const duplicate = seen.get(fingerprint)
    if (duplicate !== undefined)
      add(
        'R-06',
        'Block',
        'Duplicate invoice',
        number + ' · ' + rupees(total),
        duplicate < 0 ? 'Already authorised in a prior run' : batch.entries[duplicate].source.name,
      )
    else seen.set(fingerprint, id)
    if (batch.extractionOnly)
      return {
        id,
        status: findings.some((f) => f.status === 'Block') ? 'Block' : 'Hold',
        computed,
        allowed: null,
        invoice,
        findings,
        duplicate,
      }
    const debit = debits.find((d) => key(d.gstin, d.number) === key(gstin, number))
    if (debit)
      add(
        'Statement',
        'Block',
        'A debit already exists',
        rupees(total),
        rupees(debit.total) + ' on ' + debit.date,
      )
    if (po === 'NONE') {
      if (total <= policy.noPO)
        add(
          'R-04',
          'Review',
          'No purchase order',
          rupees(total),
          rupees(policy.noPO) + ' limit · ' + policy.approver,
        )
      else
        add(
          'R-04',
          'Hold',
          'Purchase order required',
          rupees(total),
          rupees(policy.noPO) + ' limit',
          'Request the order from purchasing.',
        )
      eligible = base
    } else
      for (const l of lines) {
        const k = key(gstin, po, l.description)
        const matches = orders.filter((o) => key(o.gstin, o.po, o.description) === k)
        if (matches.length !== 1) {
          add(
            'R-04',
            'Hold',
            'Purchase order line missing or ambiguous',
            l.description,
            'PO ' + po,
            'Ask purchasing for a matching open order line.',
          )
          continue
        }
        const order = matches[0]
        const open = Math.max(
          0,
          Math.round((order.open - (reserved.get(k) ?? 0) - (usage.get(k) ?? 0)) * 1000) / 1000,
        )
        const qty = Math.min(open, l.qty)
        usage.set(k, (usage.get(k) ?? 0) + qty)
        if (l.qty > open)
          add(
            'R-04',
            open ? 'Review' : 'Hold',
            'Quantity exceeds PO · ' +
              inr(lineValue(l.qty, l.rate) - lineValue(qty, l.rate)) +
              ' extra before tax',
            l.qty + ' pcs · ' + l.description,
            open + ' pcs · PO ' + po,
          )
        const over =
          BigInt(paise(l.rate)) * 10000n >
          BigInt(paise(order.rate)) * BigInt(10000 + paise(policy.price))
        if (over)
          add(
            'R-05',
            'Review',
            'Unit price above tolerance',
            rupees(l.rate) +
              (order.rate ? ' (+' + Number(((l.rate / order.rate - 1) * 100).toFixed(2)) + '%)' : ''),
            rupees(order.rate) + ' · ' + policy.price + '% tolerance',
          )
        const lineCap = lineValue(qty, over ? order.rate : l.rate)
        matched.push({
          open,
          qty,
          rate: order.rate,
          eligible: lineCap,
          receipt: order.receipt,
          orderRow: orders.indexOf(order) + 2,
        })
        eligible += lineCap
        if (!order.receipt.trim())
          add(
            'R-07',
            'Hold',
            'Goods receipt missing',
            l.description,
            'Receipt for PO ' + po,
            'Ask receiving for proof of delivery for ' + number + ' before ' + invoice.due + '.',
          )
      }
    const vendors = suppliers.filter((s) => s.gstin === gstin)
    const master = vendors[0]
    if (vendors.length !== 1)
      add('R-08', 'Hold', 'Vendor record required', gstin, 'One verified supplier record')
    else if (
      master.account !== invoice.account ||
      master.ifsc !== invoice.ifsc ||
      key(master.vendor) !== key(invoice.vendor)
    )
      add(
        'R-08',
        'Block',
        'Supplier details changed',
        invoice.vendor + ' · ' + invoice.account + ' · ' + invoice.ifsc,
        master.vendor + ' · ' + master.account + ' · ' + master.ifsc,
        'Call ' +
          master.phone +
          ' from the supplier register. Verify the change independently and record when it arrived.',
      )
    if (eligible === 0 && findings.length === 0)
      add('R-05', 'Hold', 'Check the agreed amount', 'Zero eligible value', 'A positive matched amount')
    const status =
      (['Block', 'Hold', 'Review'] as const).find((s) => findings.some((f) => f.status === s)) ?? 'Pass'
    const restricted = status === 'Block' || status === 'Hold' || findings.some((f) => f.rule === 'R-02')
    const eligibleTaxes = taxes.map((t) => taxValue(eligible, t.rate))
    const cap = eligible === base ? computed : eligible + eligibleTaxes.reduce((n, tax) => n + tax, 0)
    const allowed = restricted || cap <= 0 ? null : Math.min(cap, computed)
    if (allowed) for (const [k, n] of usage) reserved.set(k, (reserved.get(k) ?? 0) + n)
    return {
      id,
      status,
      findings,
      invoice,
      computed,
      allowed,
      duplicate,
      matched: matched.length === lines.length ? matched : undefined,
      eligibleTaxes,
    }
  })
}
