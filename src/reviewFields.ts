import { billFields } from './billFields'
import type { Review } from '../shared/review'

export const emptyLine = { description: '', qty: '', rate: '', amount: '' }
export const emptyTax = { head: '', rate: '', amount: '' }
export function reviewFields(raw: string): Review {
  const header = billFields(raw)
  const rows = raw
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
  const lines: Review['lines'] = []
  const taxes: Review['taxes'] = []
  let item: typeof emptyLine | undefined
  let tax: typeof emptyTax | undefined
  let account = '',
    ifsc = '',
    rounding = '0'
  const amount = (s: string) => s.replace(/^(?:₹|INR|Rs\.?)\s*/i, '').trim()
  for (const row of rows) {
    const field = row.match(/^(.*?)(?:\s*[:|=]\s*|\s+)(.+)$/)
    if (!field) continue
    const [, label, value] = field
    const bank = row.match(
      /^(?:bank\s+)?(?:account|a\/c)(?:\s*(?:no\.?|number|#))?\s*[:|=-]?\s*([\d ]{6,30})\b/i,
    )
    if (bank && !account) account = bank[1].replaceAll(' ', '')
    const code = row.match(/\bIFSC(?: code)?\s*[:|=-]?\s*([a-z0-9]{11})\b/i)
    if (code && !ifsc) ifsc = code[1].toUpperCase()
    const round = row.match(/^round(?:ing|[ -]?off)\s*[:|=]?\s*([+-]?[\d.]+)$/i)
    if (round) rounding = round[1].replace(/^\+/, '')
    const desc = row.match(/^(?:item(?: description)?|description)\s*[:|=]\s*(.+)$/i)
    if (desc) {
      item = { ...emptyLine, description: desc[1] }
      tax = undefined
      lines.push(item)
      continue
    }
    const head = row.match(/^(?:head\s*[:|=]\s*)?(IGST|CGST|SGST)\b(.*)$/i)
    if (head) {
      const values = head[2]
        .trim()
        .match(/^[:|@=\s]*(?:(\d+(?:\.\d+)?)\s*%\s*[:|=]?\s*)?(?:₹|INR|Rs\.?)?\s*([\d,.]+)?$/i)
      tax = { head: head[1].toUpperCase(), rate: values?.[1] ?? '', amount: values?.[2] ?? '' }
      item = undefined
      taxes.push(tax)
      continue
    }
    if (item && /^(qty|quantity)$/i.test(label)) item.qty = value
    if (item && /^unit (?:price|rate)\s*[:|=]?\s*/i.test(row))
      item.rate = amount(row.replace(/^unit (?:price|rate)\s*[:|=]?\s*/i, ''))
    if (item || tax) {
      const active = (tax ?? item)!
      if (/^rate$/i.test(label) && !active.rate) active.rate = amount(value).replace(/%$/, '')
      if (/^amount$/i.test(label) && !active.amount) active.amount = amount(value)
    }
    // Only treat a row as a table item when it ends in quantity, unit price and printed amount.
    const table = row.match(/^(.+?)\s+(\d+(?:\.\d+)?)\s+(?:pcs?\s+)?([\d,.]+)\s+([\d,.]+)$/i)
    if (
      table &&
      !/\b(?:total|tax|gst|cgst|sgst|igst|bank|account|date|invoice|amount|balance)\b/i.test(table[1]) &&
      /\p{L}/u.test(table[1])
    ) {
      item = { description: table[1], qty: table[2], rate: table[3], amount: table[4] }
      tax = undefined
      lines.push(item)
    }
  }
  if (!lines.length) lines.push({ ...emptyLine })
  if (!taxes.length) taxes.push({ ...emptyTax, amount: header.tax })
  return { ...header, lines, taxes, account, ifsc, rounding }
}
