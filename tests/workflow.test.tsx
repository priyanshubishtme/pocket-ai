// @vitest-environment jsdom
import { it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Desk from '../src/Desk'
import Home from '../src/Home'
import { exampleBatch } from '../server/fixtures'
import { defaults } from '../shared/model'
import { verify } from '../shared/verify'
import type { Desk as State } from '../shared/desk'
// jsdom has dialog elements but does not implement their native methods.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true
}
HTMLDialogElement.prototype.close = function () {
  this.open = false
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
const btn = (name: RegExp) => screen.getByRole('button', { name })
it('explains the checks, offers a tour and links to the demo', async () => {
  const user = userEvent.setup()
  render(<Home />)
  expect(screen.getByRole('link', { name: 'Try sample run' }).getAttribute('href')).toBe('#demo')
  await user.click(btn(/Watch tour/))
  await user.click(btn(/Next/))
  expect(screen.getByText(/44 billed/)).toBeTruthy()
  await user.click(btn(/Close/))
  await user.click(btn(/Verification/))
  expect(screen.getByText('GST split')).toBeTruthy()
})
it('walks the exception queue, inspects a hold and reviews the export controls', async () => {
  const batch = exampleBatch()
  const d: State = {
    run: 'sample',
    runs: ['sample'],
    batch,
    revision: 2,
    by: 'Meera Shah',
    pending: false,
    connected: false,
    demo: true,
    history: [],
    policy: defaults,
    rows: verify(batch, defaults),
    payments: [],
    returned: [],
  }
  const calls: string[] = []
  vi.stubGlobal('fetch', async (url: string, opts: RequestInit) => {
    if (url === '/api/action') {
      const { action } = JSON.parse(String(opts.body))
      calls.push(action.kind)
      if (action.kind === 'return') d.returned.push(action.id)
      if (action.kind === 'approve') {
        const r = d.rows[action.ids[0]]
        d.payments.push({
          id: r.id,
          invoice: r.invoice!.number,
          payee: r.invoice!.vendor,
          account: r.invoice!.account,
          ifsc: r.invoice!.ifsc,
          amount: r.allowed!,
          on: action.on,
          hash: '',
        })
      }
    }
    return Response.json(url === '/api/desk' ? d : { demo: true })
  })
  const user = userEvent.setup()
  render(<Desk sample />)
  await screen.findByText('12 passed')
  expect(screen.getByText('₹17,856')).toBeTruthy()
  await user.click(btn(/Approve 40 pcs/))
  await user.click(btn(/Confirm ₹1,17,056/))
  await screen.findByText(/Approval recorded/)
  expect(screen.getByText(/18% of ₹47,500 = ₹8,550/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: /^Approve / })).toBeNull()
  await user.click(btn(/Mark for return/))
  await user.click(btn(/Confirm return/))
  await screen.findByText(/Marked for return. Contact/)
  expect(screen.getByText(/Call the number on file/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: /^Approve / })).toBeNull()
  await user.click(btn(/INV-2297/))
  expect(screen.getByText(/Ask receiving/)).toBeTruthy()
  await user.click(btn(/View evidence/))
  expect(screen.getByText('Extracted fields')).toBeTruthy()
  await user.click(btn(/Close/))
  await user.click(btn(/Payment run/))
  expect(btn(/Bank CSV/).hasAttribute('disabled')).toBe(false)
  expect(btn(/Audit pack/)).toBeTruthy()
  expect(calls).toEqual(['approve', 'return'])
})
