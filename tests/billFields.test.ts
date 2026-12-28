import { reviewFields } from '../src/reviewFields'
import { reviewedFields } from '../shared/review'
import { it, expect } from 'vitest'
import { billFields } from '../src/billFields'
it('preserves dates and separates the subtotal, split tax and invoice total', () => {
  expect(
    billFields(`Ravi Stores
Tax invoice
Invoice No. : INV-510
GSTIN: 07ABCDE1000F1Z5
Date: 05/06/2026
Payment Due Date: 25 Jun 2026
PO No: GR-24
Subtotal 1,00,000
CGST 9% 9,000.00
SGST 9% 9,000.00
Grand Total INR 1,18,000.00`),
  ).toEqual({
    supplier: 'Ravi Stores',
    number: 'INV-510',
    date: '05/06/2026',
    due: '25 Jun 2026',
    po: 'GR-24',
    gstin: '07ABCDE1000F1Z5',
    subtotal: '100000',
    tax: '18000.00',
    total: '118000.00',
  })
})
it('does not fill an unknown total with the subtotal or the GST rate', () => {
  const result = billFields('SUB TOTAL 1400\nGST 18%\nTotal in words: one thousand')
  expect(result.total).toBe('')
  expect(result.tax).toBe('')
})
it('reads the printed Vouch PDF field format', () => {
  expect(
    billFields(
      'VENDOR | Hill Produce\nNUMBER | HP-001\nDATE | 2026-12-08\nDUE | 2026-12-24\nTOTAL | 5192',
    ),
  ).toMatchObject({
    supplier: 'Hill Produce',
    number: 'HP-001',
    date: '2026-12-08',
    due: '2026-12-24',
    total: '5192',
  })
})
it('reads dates beside another field and prefers the final total over an earlier total', () => {
  expect(
    billFields(`Invoice No: GH-110 Invoice Date: 11/12/2026 Due Date: 24/12/2026
Total 700
GST 18% 126
Grand Total: ₹826.00`),
  ).toMatchObject({
    number: 'GH-110',
    date: '11/12/2026',
    due: '24/12/2026',
    total: '826.00',
    tax: '126',
  })
})
it('keeps a single item amount separate from tax and does not guess a multi-item subtotal', () => {
  const bill = '02 ITEMS / INR\nAMOUNT | 109120\n03 TAX / INR\nAMOUNT | 19641.6'
  expect(billFields(bill).subtotal).toBe('109120')
  expect(billFields(bill.replace('03 TAX', 'AMOUNT | 2000\n03 TAX')).subtotal).toBe('')
})
it('keeps item amounts, split GST and leading account digits for review', () => {
  const draft = reviewFields(`Ravi Stores
Invoice No. RS-773
Date: 12/01/2026
Due: 22/01/2026
PO: P1
GSTIN: 07ABCDE1000F1Z5
Steel bolt 2 50 100
Steel plate 1 300 300
CGST 9% 36.00
SGST 9% 36.00
Total 472
Account No. 000012345678
IFSC DEMO0000145`)
  const { reading, issues } = reviewedFields(draft)
  expect(issues).toEqual([])
  expect(reading.account.v).toBe('000012345678')
  expect(reading.date.v).toBe('2026-01-12')
  expect(reading.lines.map((l) => l.amount.v)).toEqual([100, 300])
  expect(reading.taxes.map((t) => t.head.v)).toEqual(['CGST', 'SGST'])
})
it('reads labelled item and tax amounts independently', () => {
  const draft = reviewFields(
    'DESCRIPTION | Box\nQTY | 44\nRATE | 2480\nAMOUNT | 109120\nHEAD | IGST\nRATE | 18\nAMOUNT | 19641.6\nROUNDING | 0.4',
  )
  expect(draft.lines[0]).toEqual({ description: 'Box', qty: '44', rate: '2480', amount: '109120' })
  expect(draft.taxes[0]).toEqual({ head: 'IGST', rate: '18', amount: '19641.6' })
  expect(draft.rounding).toBe('0.4')
})
