import { useState } from 'react'
import {
  ArrowUpRight,
  FileText,
  ChevronDown,
  ShieldAlert,
  Check,
  AlertTriangle,
  Clock3,
} from 'lucide-react'
import { inr, rupees, type Result, type Reading, type Source } from '../shared/model'
import { outstanding, type Desk } from '../shared/desk'
import { Share } from './Reports'
import { Modal } from './common'

export function Badge({ status }: { status: Result['status'] }) {
  const Icon = { Pass: Check, Block: ShieldAlert, Review: AlertTriangle, Hold: Clock3 }[status]
  return (
    <span className={'badge ' + status}>
      <Icon size={13} />
      {status}
    </span>
  )
}
const fieldNames: Record<string, string> = {
  vendor: 'Supplier',
  gstin: 'GSTIN',
  number: 'Bill number',
  date: 'Bill date',
  due: 'Due date',
  po: 'Purchase order',
  account: 'Account number',
  ifsc: 'IFSC',
  total: 'Total (₹)',
  rounding: 'Rounding (₹)',
  qty: 'Quantity',
  amount: 'Amount (₹)',
  description: 'Description',
  head: 'GST type',
}
function fieldLabel(label: string, index: number, count: number) {
  const prefix =
    index === 0 ? '' : index <= count ? 'Item ' + index + ' · ' : 'Tax ' + (index - count) + ' · '
  return prefix + (fieldNames[label] ?? (index <= count ? 'Unit price (₹)' : 'Rate (%)'))
}
function fields(r: Reading, csv = false) {
  const { lines, taxes, ...header } = r
  return [header, ...lines, ...taxes].flatMap((group, index) =>
    Object.entries(group).map(([label, field]) => (
      <tr key={index + label}>
        <td>{fieldLabel(label, index, lines.length)}</td>
        <td>{field.v === null || field.c < 0.85 ? <mark>{field.v ?? 'Unreadable'}</mark> : field.v}</td>
        {!csv && (
          <>
            <td>{Math.round(field.c * 100)}%</td>
            <td>{field.at}</td>
          </>
        )}
      </tr>
    )),
  )
}
function Original({ source }: { source: Source }) {
  return (
    <div className="original">
      <a target="_blank" rel="noreferrer" href={'/api/file/' + source.hash}>
        <FileText size={16} /> {source.name} <ArrowUpRight size={16} />
      </a>
      <code>{source.hash}</code>
    </div>
  )
}
export function Invoice({
  d,
  row,
  approve,
  sendBack,
  disabled,
}: {
  d: Desk
  row: Result
  approve: () => void
  sendBack: () => void
  disabled: boolean
}) {
  const [show, set] = useState(false)
  const batch = d.batch!
  const { reading: r, source, review } = batch.entries[row.id]
  const inv = row.invoice
  const order = batch.records.orders.filter((o) => o.po === inv?.po && o.gstin === inv.gstin)
  const same = row.duplicate !== undefined && row.duplicate >= 0 ? batch.entries[row.duplicate] : null
  const supplier = batch.records.suppliers.find((s) => s.gstin === inv?.gstin)
  const payment = d.payments.find((p) => p.id === row.id)
  const qty =
    inv?.lines.length === 1 && row.findings.some((f) => f.rule === 'R-04') && row.matched
      ? row.matched[0].qty
      : null
  return (
    <article className="invoice surface">
      <div className="between">
        <span className="tiny">{r.number.v ?? source.name}</span>
        <Badge status={row.status} />
      </div>
      <div className="between invoiceTitle">
        <h2>{r.vendor.v ?? 'Unknown supplier'}</h2>
        <h2>{r.total.v !== null ? rupees(r.total.v) : '—'}</h2>
      </div>
      <div className="meta">
        Issued {r.date.v ?? '—'} <span>·</span> Due {r.due.v ?? '—'} <span>·</span>{' '}
        {r.po.v === 'NONE' ? 'No PO' : 'PO ' + (r.po.v ?? '—')}
      </div>
      {batch.extractionOnly && (
        <details className="readFields" open>
          <summary>
            {review ? 'Reviewed details' : 'Extracted fields'} <ChevronDown size={16} />
          </summary>
          {review && (
            <p>Entered or confirmed by the reviewer. Use Continue review to see unfinished fields.</p>
          )}
          <p>Check these values against the original. Highlighted fields need a closer look.</p>
          <div className="math">
            <table>
              <thead>
                <tr>
                  <th>Field</th>
                  <th>Value</th>
                  {!review && (
                    <>
                      <th>Confidence</th>
                      <th>Source</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>{fields(r, !!review)}</tbody>
            </table>
          </div>
          <Original source={source} />
        </details>
      )}
      <div className="findings">
        {row.findings.map((f, i) => (
          <section key={i} className={'finding ' + f.status}>
            <h3>
              <small>{f.rule}</small> {f.title}
            </h3>
            <div className="compare">
              <div>
                <small>Invoice</small>
                <strong>{f.observed}</strong>
              </div>
              <div>
                <small>Expected or on file</small>
                <strong>{f.expected}</strong>
              </div>
            </div>
            {f.action && <p>{f.action}</p>}
            {f.rule === 'R-08' && f.status === 'Block' && (
              <div className="callback">
                {[
                  'Call the number on file, ' + supplier?.phone,
                  'Confirm the account and IFSC with a known contact',
                  'Record when the change arrived and request verified documents',
                ].map((t) => (
                  <label key={t}>
                    <input type="checkbox" /> {t}
                  </label>
                ))}
                <small>This checklist is a reminder only. Approval stays blocked.</small>
              </div>
            )}
          </section>
        ))}
        {!row.findings.length && (
          <div className="finding Pass">
            <h3>All checks passed</h3>
            <p>The invoice is eligible for the payment run.</p>
          </div>
        )}
      </div>
      {same && (
        <div className="compare">
          <div>
            Earlier file
            <Original source={same.source} />
          </div>
          <div>
            Duplicate
            <Original source={source} />
          </div>
        </div>
      )}
      {inv && (
        <div className="math">
          <table>
            <thead>
              <tr>
                <th>Item</th>
                {row.matched && <th>PO {inv.po}</th>}
                <th>Invoice</th>
                <th>Printed</th>
                {row.allowed !== null && <th>Eligible</th>}
              </tr>
            </thead>
            <tbody>
              {inv.lines.map((l, i) => (
                <tr key={i}>
                  <td>
                    {l.description}
                    <small className="anchor">{r.lines[i].qty.at}</small>
                  </td>
                  {row.matched && (
                    <td>
                      {row.matched[i].open} × {rupees(row.matched[i].rate)}
                      <small className="anchor">orders.csv · row {row.matched[i].orderRow}</small>
                    </td>
                  )}
                  <td>
                    {l.qty} × {rupees(l.rate)}
                  </td>
                  <td>{rupees(l.amount)}</td>
                  {row.allowed !== null && (
                    <td>{row.matched ? inr(row.matched[i].eligible) : rupees(l.amount)}</td>
                  )}
                </tr>
              ))}
              {inv.taxes.map((t, i) => (
                <tr key={i}>
                  <td>
                    {t.head}
                    <small className="anchor">{r.taxes[i].amount.at}</small>
                  </td>
                  {row.matched && <td>—</td>}
                  <td>{t.rate}%</td>
                  <td>{rupees(t.amount)}</td>
                  {row.allowed !== null && (
                    <td>{row.eligibleTaxes ? inr(row.eligibleTaxes[i]) : '—'}</td>
                  )}
                </tr>
              ))}
              {inv.rounding !== 0 && (
                <tr>
                  <td colSpan={row.matched ? 3 : 2}>Rounding</td>
                  <td>{rupees(inv.rounding)}</td>
                  {row.allowed !== null && (
                    <td>{row.allowed === row.computed ? rupees(inv.rounding) : '—'}</td>
                  )}
                </tr>
              )}
              <tr>
                <th colSpan={row.matched ? 3 : 2}>Recomputed total</th>
                <th>{inr(row.computed!)}</th>
                {row.allowed !== null && <th>{inr(row.allowed)}</th>}
              </tr>
            </tbody>
          </table>
        </div>
      )}
      <button className="link row" onClick={() => set(true)}>
        <FileText size={16} /> View evidence <ChevronDown size={15} />
      </button>
      <div className="actions">
        <Share d={d} rows={[row]} contact />
        {outstanding(d, row) ? (
          <>
            <button className="secondary" disabled={disabled} onClick={sendBack}>
              Mark for return
            </button>
            {row.allowed !== null && (
              <button
                className="primary"
                disabled={disabled || (inv?.po === 'NONE' && d.by !== d.policy.approver)}
                onClick={approve}
              >
                Approve {qty ? qty + ' pcs · ' : ''}
                {inr(row.allowed)}
              </button>
            )}
          </>
        ) : (
          <b>
            {payment ? 'Approved ' + inr(payment.amount) + ' for ' + payment.on : 'Marked for return'}
          </b>
        )}
      </div>
      {show && (
        <Modal wide title="Invoice evidence" close={() => set(false)}>
          <Original source={source} />
          {source.type === 'application/pdf' ? (
            <iframe title="Original invoice" src={'/api/file/' + source.hash} />
          ) : source.type === 'text/csv' ? (
            <p>Spreadsheet row {row.id + 2}. Download the original CSV above to check the values.</p>
          ) : (
            <img className="scan" alt="Original invoice" src={'/api/file/' + source.hash} />
          )}
          <h3>
            {review
              ? 'Reviewed values'
              : source.type === 'text/csv'
                ? 'Imported values'
                : 'Extracted fields'}
          </h3>
          {!review && source.type !== 'text/csv' && (
            <p>Each field lists confidence and its page and block on the document.</p>
          )}
          <div className="math">
            <table>
              <thead>
                <tr>
                  <th>Field</th>
                  <th>Value</th>
                  {!review && source.type !== 'text/csv' && (
                    <>
                      <th>Confidence</th>
                      <th>Source</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>{fields(r, !!review || source.type === 'text/csv')}</tbody>
            </table>
          </div>
          {batch.references.length > 0 && <h3>Reference files</h3>}
          {order.map((o) => (
            <p key={o.description}>
              PO {o.po} · {o.description} · {o.open} pcs at {rupees(o.rate)} ·{' '}
              {o.receipt || 'Missing receipt'}
            </p>
          ))}
          {batch.references.map((s) => (
            <Original key={s.name} source={s} />
          ))}
        </Modal>
      )}
    </article>
  )
}
