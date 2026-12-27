import { it, expect, describe } from 'vitest'
import { exampleBatch } from '../server/fixtures'
import { defaults, extraction } from '../shared/model'
import { verify } from '../shared/verify'
const batch = exampleBatch()
const rows = verify(batch, defaults)
describe('payment checks', () => {
  it('clears twelve invoices without review', () =>
    expect(rows.filter((r) => r.status === 'Pass')).toHaveLength(12))
  it.each([
    [0, 'R-04', 'Review'],
    [1, 'R-02', 'Review'],
    [2, 'R-08', 'Block'],
    [3, 'R-06', 'Block'],
    [4, 'R-04', 'Review'],
    [5, 'R-05', 'Review'],
    [6, 'R-07', 'Hold'],
    [7, 'R-01', 'Block'],
    [11, 'Statement', 'Block'],
    [13, 'R-03', 'Block'],
  ] as const)('case %i triggers %s', (i, rule, status) => {
    const row = rows[12 + i]
    expect(row.status).toBe(status)
    expect(row.findings.map((f) => f.rule)).toContain(rule)
    if (status !== 'Review') expect(row.allowed).toBeNull()
  })
  it('limits approval to 40 pieces including GST', () => {
    expect(rows[12].allowed).toBe(11705600)
    expect(rows[12].eligibleTaxes).toEqual([1785600])
    expect(rows[12].matched?.[0]).toMatchObject({ open: 40, qty: 40, rate: 2480, receipt: 'GRN-8871' })
    expect(rows[12].findings[0].title).toContain('9,920')
  })
  it('stops an incorrect line under a correct total', () =>
    expect(rows[19].computed).toBe(rows[19].invoice!.total * 100))
  it('shows recomputed tax and requires a revision', () => {
    expect(rows[13].findings[0].expected).toContain('8,550')
    expect(rows[13].allowed).toBeNull()
  })
  it('rejects fields beyond the extraction contract', () =>
    expect(extraction.safeParse({ ...batch.entries[0].reading, approve: true }).success).toBe(false))
  it('holds obscured and uncertain fields', () => {
    const b = exampleBatch()
    b.entries[0].reading.total.v = null
    b.entries[1].reading.account.c = 0.7
    expect(
      verify(b, defaults)
        .slice(0, 2)
        .map((r) => r.status),
    ).toEqual(['Hold', 'Hold'])
  })
  it('blocks IFSC changes even at the loosest thresholds', () => {
    const b = exampleBatch()
    b.entries[0].reading.ifsc.v = 'FAKE0000001'
    expect(verify(b, { ...defaults, price: 100, tax: 100 })[0].allowed).toBeNull()
  })
  it('compares against previously approved documents', () =>
    expect(verify(batch, defaults, [rows[0].invoice!])[0].status).toBe('Block'))
  it('reserves PO quantities across multiple invoices', () => {
    const b = exampleBatch()
    const next = structuredClone(b.entries[0])
    next.reading.number.v = 'NEW'
    b.entries.push(next)
    expect(verify(b, defaults).at(-1)?.allowed).toBeNull()
  })
})
