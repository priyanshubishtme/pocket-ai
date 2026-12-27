import { extraction, type Batch, type Invoice, type Reading, type Records } from '../shared/model'

export function labelled(i: Invoice): Reading {
  function box<T extends object>(values: T, n: number) {
    return Object.fromEntries(Object.entries(values).map(([k, v]) => [k, { v, c: 1, at: 'p1:b' + n }]))
  }
  const { lines, taxes, total, rounding, account, ifsc, ...info } = i
  return extraction.parse({
    ...box(info, 1),
    lines: lines.map((l, n) => box(l, 2 + n)),
    taxes: taxes.map((t, n) => box(t, 2 + lines.length + n)),
    ...box({ total, rounding }, 2 + lines.length + taxes.length),
    ...box({ account, ifsc }, 3 + lines.length + taxes.length),
  })
}
export const cases = [
  'quantity',
  'tax',
  'bank',
  'duplicate',
  'noPO',
  'price',
  'receipt',
  'line',
  'quantity',
  'receipt',
  'price',
  'paid',
  'bank',
  'total',
  'tax',
  'receipt',
  'quantity',
  'price',
]
const names = [
  'Sharma Industrial Supplies',
  'Nanda Metals',
  'Arora Electricals',
  'Lotus Packaging',
  'Sagar Logistics',
  'Kaveri Steels',
  'Pine Tools',
  'Ahuja Traders',
  'Everest Hardware',
  'Prakash Bearings',
  'Summit Components',
  'Joshi Plastics',
  'Mehta Cables',
  'Uday Hardware',
  'Sethi Enterprises',
]
export function fixtures() {
  const records: Records = { orders: [], suppliers: [], debits: [] }
  const invoices: Invoice[] = []
  names.forEach((vendor, i) =>
    records.suppliers.push({
      vendor,
      gstin: '07ABCDE' + (1000 + i) + 'F1Z5',
      account: '00009000' + (4471 + i),
      phone: '+91 00000 00' + (100 + i),
      ifsc: 'DEMO0000145',
    }),
  )
  for (let i = 0; i < 30; i++) {
    const kind = cases[i]
    const { gstin, vendor, account, ifsc } = records.suppliers[i % names.length]
    const description =
      kind === 'quantity'
        ? 'MS angle 40x40, 4 mm'
        : kind === 'noPO'
          ? 'Local freight'
          : ['Steel brackets', 'PVC fittings', 'Alloy bolts', 'Packing tape', 'Copper wire'][i % 5]
    const qty = kind === 'quantity' ? 44 : kind === 'tax' ? 5 : kind === 'noPO' ? 1 : 10 + i
    const rate =
      kind === 'quantity'
        ? 2480
        : kind === 'tax'
          ? 9500
          : kind === 'price'
            ? 1060
            : kind === 'noPO'
              ? 3200
              : 150 + i * 25
    const amount = qty * rate
    const total = Math.round(amount * 1.18)
    const po = kind === 'noPO' ? 'NONE' : String(4412 + i)
    const number = 'INV-' + (2291 + i)
    const invoice: Invoice = {
      vendor,
      gstin,
      number,
      po,
      account: kind === 'bank' ? '000090009301' : account,
      ifsc,
      date: '2026-12-24',
      due: '2026-12-31',
      lines: [{ description, qty, rate, amount: amount + (kind === 'line' ? 120 : 0) }],
      taxes: [{ head: 'IGST', rate: 18, amount: kind === 'tax' ? 7600 : (amount * 18) / 100 }],
      total: total + (kind === 'total' ? 1 : 0),
      rounding: Math.round(total * 100 - amount * 118) / 100,
    }
    invoices.push(invoice)
    if (po !== 'NONE')
      records.orders.push({
        gstin,
        po,
        description,
        open: kind === 'quantity' ? 40 : qty,
        rate: kind === 'price' ? 1000 : rate,
        receipt: kind === 'receipt' ? '' : 'GRN-' + (8871 + i),
      })
    if (kind === 'paid') records.debits.push({ gstin, number, total, date: '2026-12-25' })
  }
  invoices[3] = structuredClone(invoices[18])
  records.orders = records.orders.filter((o) => o.po !== '4415')
  return { invoices, records }
}

export function exampleBatch(): Batch {
  const { invoices, records } = fixtures()
  // Read the clean original before its re-submission.
  return {
    entries: [...invoices.slice(18), ...invoices.slice(0, 18)].map((i, index) => ({
      reading: labelled(i),
      source: {
        name: i.number + (index === 15 ? '-copy' : '') + '.pdf',
        hash: '',
        type: 'application/pdf',
      },
    })),
    records,
    references: [],
  }
}
