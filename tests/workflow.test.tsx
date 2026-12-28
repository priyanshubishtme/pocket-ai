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
it.runIf(process.env.VOUCH_LIVE_TEST === 'true')(
  'completes the desk workflow against the deployed API',
  async () => {
    // Use a new anonymous sample session and only the fictional built-in records.
    const network = globalThis.fetch
    let cookie = ''
    vi.stubGlobal('fetch', async (path: string, options: RequestInit = {}) => {
      const res = await network(new URL(path, 'https://vouch-desk.onrender.com'), {
        ...options,
        redirect: 'error',
        headers: { ...options.headers, Cookie: cookie },
      })
      if (path === '/api/session') {
        expect((await res.clone().json()).demo).toBe(true)
        cookie = res.headers.get('set-cookie')!.split(';')[0]
      }
      return res
    })
    const user = userEvent.setup()
    const wait = (pattern: RegExp) => screen.findByText(pattern, {}, { timeout: 90000 })
    render(<Desk sample />)
    await wait(/12 passed/)
    await user.click(btn(/Approve 40 pcs/))
    await user.click(btn(/Confirm ₹1,17,056/))
    await wait(/Approval recorded/)
    expect(screen.getByText(/18% of ₹47,500 = ₹8,550/)).toBeTruthy()
    await user.click(btn(/Mark for return/))
    await user.click(btn(/Confirm return/))
    await wait(/Marked for return. Contact/)
    expect(screen.getByText(/Call the number on file/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Approve / })).toBeNull()
    await user.click(btn(/Payment run/))
    await user.click(btn(/Review 12 passed/))
    await user.click(btn(/Confirm ₹/))
    await wait(/Approval recorded/)
    expect(screen.getAllByRole('row')).toHaveLength(14)
    await user.click(btn(/Audit log/))
    expect(screen.getByText(/INV-2291 · Sharma/)).toBeTruthy()
  },
  180000,
)
it('explains the checks, offers a tour and links to the demo', async () => {
  const user = userEvent.setup()
  render(<Home />)
  const sampleLinks = screen.getAllByRole('link', { name: 'Try sample run' })
  expect(sampleLinks.map((link) => link.getAttribute('href'))).toEqual(['#demo', '#demo'])
  await user.click(btn(/Watch tour/))
  await user.click(btn(/Next/))
  expect(screen.getByText('44 billed · 40 ordered')).toBeTruthy()
  await user.click(btn(/Close/))
  expect(screen.getByRole('link', { name: 'See all invoice checks' }).getAttribute('href')).toBe(
    '#checks',
  )
})
it('shows a bill comparison and answers shopkeepers’ questions on the landing page', async () => {
  const user = userEvent.setup()
  render(<Home />)
  expect(screen.getByRole('region', { name: 'What Vouch checks for you' }).id).toBe('features')
  expect(screen.getByText('₹9,920')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Try this example' }).getAttribute('href')).toBe('#demo')
  expect(screen.getByRole('region', { name: 'Common questions' }).id).toBe('faq')
  const question = screen.getByText('Does Vouch pay my suppliers?')
  await user.click(question)
  expect(question.closest('details')?.open).toBe(true)
  expect(screen.getByText(/make payments through your bank/)).toBeTruthy()
  await user.click(question)
  expect(question.closest('details')?.open).toBe(false)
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
  await user.click(btn(/6 blocked/))
  expect(screen.getByText(/Call the number on file/)).toBeTruthy()
  await user.click(btn(/6 blocked/))
  await user.click(btn(/INV-2291/))
  await user.keyboard('{ArrowDown}')
  expect(screen.getByText(/18% of ₹47,500 = ₹8,550/)).toBeTruthy()
  await user.keyboard('{ArrowUp}')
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
  await user.click(btn(/Flag log/))
  expect(screen.getByText('18 flagged bills')).toBeTruthy()
  await user.selectOptions(screen.getByLabelText('Flag or decision'), 'Approved')
  await user.click(btn(/Share report/))
  expect(screen.getByText(/HP-001|Issued .*Approved/).textContent).toContain('INV-2291')
  await user.click(btn(/Close/))
  await user.selectOptions(screen.getByLabelText('Flag or decision'), 'Block')
  await user.click(screen.getAllByRole('button', { name: 'Contact client' })[0])
  const preview = document.querySelector('.previewReport')!.textContent
  expect(preview).toContain('INV-2293')
  expect(preview).not.toContain(d.rows[14].invoice!.account)
  expect(preview).not.toContain(d.rows[14].invoice!.ifsc)
  await user.click(btn(/Close/))
  await user.click(btn(/Review queue/))
  await user.click(btn(/INV-2297/))
  expect(screen.getByText(/Ask receiving/)).toBeTruthy()
  await user.click(btn(/View evidence/))
  expect(screen.getByText('Extracted fields')).toBeTruthy()
  await user.click(btn(/Close/))
  await user.click(btn(/Payment run/))
  expect(btn(/Bank CSV/).hasAttribute('disabled')).toBe(false)
  expect(btn(/Audit pack/)).toBeTruthy()
  expect(calls).toEqual(['approve', 'return'])
  await user.click(btn(/Review queue/))
  await user.click(btn(/INV-2297/))
  await user.click(btn(/Mark for return/))
  await user.click(btn(/Confirm return/))
  await screen.findByText(/Marked for return. Contact/)
  expect(btn(/INV-2298/).getAttribute('aria-current')).toBe('true')
  expect(document.activeElement).toBe(btn(/INV-2298/))
})
