// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import BillUpload from '../src/BillUpload'
import { readDocument } from '../src/localReader'

vi.mock('../src/localReader', () => ({ readDocument: vi.fn() }))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

it('keeps corrections across additions and lets users retry a failed bill without uploading any files', async () => {
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = () => 'blob:preview'
      static revokeObjectURL = vi.fn()
    },
  )
  vi.stubGlobal('requestAnimationFrame', vi.fn())
  const submit = vi.fn()
  const user = userEvent.setup()
  render(
    <BillUpload connected={false} busy={false} submit={submit}>
      <p>CSV import</p>
    </BillUpload>,
  )
  const first = new File(['a'], 'scan.png', { type: 'image/png' })
  const second = new File(['b'], 'bill.pdf', { type: 'application/pdf' })
  const input = screen.getByLabelText('Select bills')
  vi.mocked(readDocument)
    .mockResolvedValueOnce({ text: 'Ravi Stores\nTotal: 1180.00', pages: 1, scanned: true })
    .mockRejectedValueOnce(new Error('Bad PDF'))
    .mockResolvedValueOnce({ text: 'ABC Stores\nTotal: 900', pages: 1, scanned: false })
  await user.upload(input, first)
  await user.click(screen.getByRole('button', { name: 'Read bill' }))
  const field = await screen.findByDisplayValue('Ravi Stores')
  await user.type(field, ' Ltd')
  await user.upload(input, second)
  await user.click(screen.getByRole('button', { name: 'Read remaining bills' }))
  expect((await screen.findByRole('alert')).textContent).toContain('bill.pdf')
  await user.click(screen.getByRole('button', { name: 'Read remaining bills' }))
  expect(await screen.findByDisplayValue('ABC Stores')).toBeTruthy()
  expect(screen.getByDisplayValue('Ravi Stores Ltd')).toBeTruthy()
  expect(vi.mocked(readDocument).mock.calls.map(([file]) => file.name)).toEqual([
    'scan.png',
    'bill.pdf',
    'bill.pdf',
  ])
  await user.click(screen.getByRole('button', { name: 'Remove scan.png' }))
  expect(screen.queryByDisplayValue('Ravi Stores Ltd')).toBeNull()
  expect(submit).not.toHaveBeenCalled()
})
