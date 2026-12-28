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
