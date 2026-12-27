import { zipSync, strToU8 } from 'fflate'
import type { Event, Payment } from '../shared/desk'
import { load } from './store'
function quote(value: string) {
  const clean = value.replace(/[\r\n\t]/g, ' ').replace(/^\s*[=+@-]/, "'$&")
  return '"' + clean.replaceAll('"', '""') + '"'
}
export function bank(payments: Payment[]) {
  return (
    [
      'Payee,Account,IFSC,AmountINR,Date,Invoice',
      ...payments.map((p) =>
        [p.payee, p.account, p.ifsc, (p.amount / 100).toFixed(2), p.on, p.invoice].map(quote).join(','),
      ),
    ].join('\r\n') + '\r\n'
  )
}
export async function audit(events: Event[], run: string) {
  const current = events.filter((e) => e.run === run)
  const zip: Record<string, Uint8Array> = {
    'audit.json': strToU8(
      JSON.stringify(
        {
          run,
          amountUnit: 'paise for payments and computed amounts, INR for readings',
          events: current,
        },
        null,
        2,
      ),
    ),
  }
  for (const f of current[0].files ?? []) zip['evidence/' + f.hash + '-' + f.name] = await load(f.hash)
  return Buffer.from(zipSync(zip, { level: 1 }))
}
