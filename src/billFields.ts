export const labels = {
  supplier: 'Supplier',
  number: 'Bill number',
  date: 'Bill date',
  due: 'Due date',
  gstin: 'Supplier GSTIN',
  po: 'Purchase order',
  subtotal: 'Subtotal',
  tax: 'GST / tax',
  total: 'Total',
}
export type BillFields = Record<keyof typeof labels, string>
const amount =
  /^(?:(?:inr|rs\.?|usd|eur|₹|\$|£|€)\s*)?([\d,]+(?:\.\d{1,2})?)(?:\s*(?:inr|rs\.?|usd|eur|₹|\$|£|€))?$/i
function money(value: string) {
  const match = amount.exec(value.trim())
  if (!match || !/^(?:\d+|\d{1,3}(?:,\d{2,3})*,\d{3})(?:\.\d{1,2})?$/.test(match[1])) return ''
  return match[1].replaceAll(',', '')
}

// Keep the printed date format. Day and month order may be ambiguous.
export function billFields(raw: string): BillFields {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    // Invoice software often places two labelled fields on one row.
    .flatMap((line) =>
      line.split(
        /(?<=[\d./-])\s+(?=(?:invoice date|bill date|due date|date|gstin(?:\/uin)?|invoice no\.?|bill no\.?|p\.?o\.? no\.?|grand total|sgst|cgst)\s*[:|#])/i,
      ),
    )
    .filter(Boolean)
  function value(label: string, parse: (v: string) => string = (v) => v) {
    const pattern = new RegExp('^(?:' + label + ')(?:\\s*[:|#=–-]\\s*|\\s+|$)(.*)$', 'i')
    for (const [i, line] of lines.entries()) {
      const m = pattern.exec(line)
      if (!m) continue
      const found = parse(m[1] || lines[i + 1] || '')
      if (found) return found
    }
    return ''
  }
  const id = (v: string) => v.match(/^[a-z0-9][a-z0-9._/-]*\b/i)?.[0] ?? ''
  const date = (v: string) =>
    v.match(
      /^(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/. ](?:\d{1,2}|[a-z]{3,9})[-/., ]+\d{2,4}|[a-z]{3,9} \d{1,2},? \d{4})\b/i,
    )?.[0] ?? ''
  const identifier = String.raw`(?:no\.?|number|num|id|#)`
  const supplier = value('(?:supplier|vendor|seller|merchant|sold by|billed by|from)(?: name)?', (v) =>
    /^(?:gst|address|code|phone|tax|id|details|&)/i.test(v)
      ? ''
      : v.split(/\s+(?:GSTIN|Invoice No|Bill No)\b/i)[0],
  )
  const heading = lines
    .slice(0, 3)
    .find(
      (l) =>
        /^[\p{L}][\p{L} .&'()-]{2,70}$/u.test(l) &&
        !/\b(invoice|bill|cash|receipt|tax|original|duplicate|copy|gstin|date|statement|estimate|to|details|order|sale|supplier|customer|vendor)\b/i.test(
          l,
        ),
    )
  const total =
    value(
      'grand total|total payable|invoice (?:amount|total|value)|net (?:payable|amount|total)|amount payable|bill total|total amount(?: payable)?',
      money,
    ) ||
    value('total', money) ||
    value('amount due|balance due|payable', money)
  const tax = value('total (?:gst|tax)|gst amount|tax|gst|igst|vat|sales tax', (v) =>
    money(v.replace(/^@?\s*\d+(?:\.\d+)?%\s*[:|]?\s*/, '')),
  )
  const split = ['cgst', 'sgst'].map((head) =>
    value(head, (v) => money(v.replace(/^@?\s*\d+(?:\.\d+)?%\s*[:|]?\s*/, ''))),
  )
  const taxAmount =
    tax ||
    (split.every(Boolean) ? (Number(split[0]) + Number(split[1])).toFixed(2) : '') ||
    (/head\s*[:|]\s*(?:igst|cgst|sgst)/i.test(raw)
      ? money(
          raw.split(/head\s*[:|]\s*(?:igst|cgst|sgst)/i)[1].match(/amount\s*[:|]\s*([\d,.]+)/i)?.[1] ??
            '',
        )
      : '')
  // An item amount is only a subtotal when this section lists exactly one amount.
  const itemSection = raw.match(/\bitems\s*\/\s*INR\b([\s\S]*?)\btax\s*\/\s*INR\b/i)?.[1]
  const itemAmounts = [...(itemSection ?? '').matchAll(/^\s*amount\s*[|:]\s*([\d,.]+)\s*$/gim)]
  return {
    supplier: supplier || heading || '',
    number:
      value('(?:tax )?(?:invoice|bill|receipt|inv\\.?)\\s*' + identifier + '|number', id) ||
      value('invoice|bill|receipt', (v) => (/\d/.test(id(v)) ? id(v) : '')),
    date: value('(?:invoice|bill|issue|receipt|inv\\.?) date|date of issue|issued(?: on)?|date', date),
    due: value('(?:payment )?due(?: date| on)?|pay by', date),
    gstin: value(
      '(?:(?:seller|supplier|vendor) )?gstin(?:/uin)?|gst no\\.?',
      (v) => v.match(/^[0-9]{2}[a-z0-9]{13}\b/i)?.[0].toUpperCase() ?? '',
    ),
    po: value('(?:purchase order|p\\.?o\\.?)(?:\\s*' + identifier + ')?', id),
    subtotal:
      value('sub[ -]?total|taxable (?:amount|value)|total before tax', money) ||
      (itemAmounts.length === 1 ? money(itemAmounts[0][1]) : ''),
    tax: taxAmount,
    total,
  }
}
