// @vitest-environment jsdom
import { it, expect, afterEach } from 'vitest'
import { render, screen, within, cleanup } from '@testing-library/react'
import { orderSchema, supplierSchema, debitSchema } from '../shared/model'
import Home from '../src/Home'
import { Guide } from '../src/Guide'
import { guides } from '../src/guides'

afterEach(cleanup)
it('connects the painted invoice example to the sample and all six guides', () => {
  render(<Home />)
  expect(screen.getByRole('heading', { name: 'Spot overcharges before you pay.' })).toBeTruthy()
  const scene = screen.getByRole('figure')
  expect(within(scene).getByRole('img', { name: /fruit seller/i }).getAttribute('src')).toBe(
    '/shopkeeper.webp',
  )
  expect(within(scene).getByText('40 ordered')).toBeTruthy()
  expect(within(scene).getByText('44 billed')).toBeTruthy()
  expect(within(scene).getByText('4 extra units')).toBeTruthy()
  const footer = within(screen.getByRole('contentinfo'))
  expect(new Set(guides.map((p) => p.slug)).size).toBe(6)
  for (const page of guides)
    expect(footer.getByRole('link', { name: page.title }).getAttribute('href')).toBe('#' + page.slug)
  expect(footer.getByRole('link', { name: 'Sample ZIP' }).getAttribute('href')).toBe('/sample.zip')
})
it.each(guides)('renders $title and a working route back to the desk', (page) => {
  render(<Guide page={page} />)
  expect(screen.getByRole('heading', { level: 1, name: page.title })).toBeTruthy()
  expect(
    within(screen.getByRole('banner'))
      .getByRole('link', { name: /Open desk/ })
      .getAttribute('href'),
  ).toBe('#desk')
  expect(
    within(screen.getByRole('contentinfo'))
      .getByRole('link', { name: page.title })
      .getAttribute('aria-current'),
  ).toBe('page')
})
it('downloads the same CSV headers as the private importer expects', () => {
  render(<Guide page={guides.find((g) => g.slug === 'files')!} />)
  for (const [key, schema] of Object.entries({
    orders: orderSchema,
    suppliers: supplierSchema,
    debits: debitSchema,
  })) {
    const name = key + '.csv'
    const link = screen.getByRole('link', { name: 'Download ' + name + ' template' })
    expect(link.getAttribute('download')).toBe(name)
    expect(decodeURIComponent(link.getAttribute('href')!.split(',')[1]).trim().split(',')).toEqual(
      Object.keys(schema.shape),
    )
  }
})
