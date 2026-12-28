import { useState } from 'react'
import { Copy, Download, Mail, Share2 } from 'lucide-react'
import { outstanding, type Desk } from '../shared/desk'
import { rupees, inr, type Result } from '../shared/model'
import { Modal } from './common'

export function stamp(value: string) {
  return (
    new Date(value).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      dateStyle: 'medium',
      timeStyle: 'short',
    }) + ' IST'
  )
}
function outcome(d: Desk, r: Result) {
  return d.returned.includes(r.id) ? 'For return' : outstanding(d, r) ? 'Open' : 'Approved'
}
function reasons(r: Result) {
  return r.findings
    .map((f) => (f.rule === 'R-08' ? 'Verify supplier details by phone' : f.title))
    .join(' / ')
}
export function report(d: Desk, rows: Result[]) {
  return [
    'Vouch · Bill review · ' + d.run.slice(0, 8),
    d.demo ? 'Sample records' : 'Review before sharing',
    rows.length +
      (rows.length === 1 ? ' bill · ' : ' bills · ') +
      rows.filter((r) => r.status !== 'Pass').length +
      ' flagged',
    '',
    ...rows.map((r) => {
      const v = d.batch!.entries[r.id].reading
      const payment = d.payments.find((p) => p.id === r.id)
      return [
        v.number.v ?? 'Unknown bill',
        v.vendor.v ?? 'Unknown supplier',
        v.total.v !== null && rupees(v.total.v),
        'Issued ' + (v.date.v ?? 'unknown'),
        'Due ' + (v.due.v ?? 'unknown'),
        r.status,
        outcome(d, r),
        reasons(r),
        payment && inr(payment.amount) + ' approved for ' + payment.on,
      ]
        .filter(Boolean)
        .join(' · ')
    }),
  ].join('\n')
}
export function Share({ d, rows, contact = false }: { d: Desk; rows: Result[]; contact?: boolean }) {
  const [open, show] = useState(false)
  const [feedback, set] = useState('')
  const [address, email] = useState('')
  const first = rows[0]
  const issue = contact && first?.findings.some((f) => f.rule === 'R-08')
  const supplier =
    contact && first?.invoice
      ? d.batch?.records.suppliers.find((s) => s.gstin === first.invoice?.gstin)
      : undefined
  const text = contact
    ? [
        'Hello,',
        'Please review the following bill and confirm the details.',
        report(d, rows),
        issue
          ? 'Please call us using the number on file. Do not send bank details by email.'
          : 'Please send a corrected copy if needed.',
        'Thank you.',
      ].join('\n\n')
    : report(d, rows)
  const subject = contact ? 'Bill review request' : 'Vouch review summary'
  function download() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
    a.download = 'vouch-review-' + d.run.slice(0, 8) + '.txt'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  }
  return (
    <>
      <button
        className={contact ? 'link row' : 'secondary'}
        disabled={!rows.length}
        onClick={() => {
          show(true)
          set('')
          email('')
        }}
      >
        {contact ? (
          <>
            <Mail size={16} />
            Contact client
          </>
        ) : (
          <>
            <Share2 /> Share report
          </>
        )}
      </button>
      {open && (
        <Modal title={contact ? 'Contact client' : 'Share report'} close={() => show(false)}>
          <p>
            {contact
              ? 'Check the recipient against your records.'
              : 'Only the displayed bills are included. Check the recipient can see every listed supplier.'}{' '}
            The email opens as a draft. Vouch never sends it.
          </p>
          {supplier && (
            <p>
              Supplier on file · {supplier.vendor} · {supplier.phone}
            </p>
          )}
          <pre className="previewReport">{text}</pre>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const body = text.length > 1200 ? 'Please review the attached report.' : text
              location.href =
                'mailto:' +
                encodeURIComponent(address) +
                '?subject=' +
                encodeURIComponent(subject) +
                '&body=' +
                encodeURIComponent(body)
            }}
          >
            <label>
              Client email
              <input
                type="email"
                value={address}
                onChange={(e) => email(e.target.value)}
                placeholder="name@company.com"
                required
                maxLength={200}
              />
            </label>
            {text.length > 1200 && <p>Download the report and attach it to your draft manually.</p>}
            <div className="reportButtons">
              <button className="primary">
                <Mail />
                Draft email
              </button>
              <button type="button" className="secondary" onClick={download}>
                <Download />
                Download
              </button>
              <button
                type="button"
                className="secondary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(text)
                    set('Report copied.')
                  } catch {
                    set('Select the text above and copy it manually.')
                  }
                }}
              >
                <Copy />
                Copy
              </button>
              {typeof navigator.share === 'function' && (
                <button
                  type="button"
                  className="secondary"
                  onClick={async () => {
                    try {
                      await navigator.share({ title: subject, text })
                    } catch {
                      set('Sharing cancelled or unavailable.')
                    }
                  }}
                >
                  Share via device
                </button>
              )}
            </div>
          </form>
          <p role="status">{feedback}</p>
        </Modal>
      )}
    </>
  )
}
export function Flags({ d, inspect, today }: { d: Desk; inspect: (id: number) => void; today: string }) {
  const [q, search] = useState('')
  const [filter, choose] = useState('All flags')
  const [deadline, when] = useState('Any due date')
  const week = new Date(Date.parse(today) + 7 * 86400000).toISOString().slice(0, 10)
  const rows = d.rows.filter((r) => {
    const v = d.batch!.entries[r.id].reading
    const due = v.due.v
    return (
      r.status !== 'Pass' &&
      (filter === 'All flags' || r.status === filter || outcome(d, r) === filter) &&
      (deadline === 'Any due date' ||
        (due && (deadline === 'Past due date' ? due < today : due >= today && due <= week))) &&
      [v.number.v, v.vendor.v, reasons(r)].join(' ').toLowerCase().includes(q.trim().toLowerCase())
    )
  })
  return (
    <section className="surface section">
      <div className="between">
        <h2>
          {rows.length} flagged {rows.length === 1 ? 'bill' : 'bills'}
        </h2>
        <Share d={d} rows={rows} />
      </div>
      <p>
        Flags stay here after approval or return. Filter by decision or by the due date printed on the
        bill.
      </p>
      <div className="reportButtons filtersLog">
        <input
          aria-label="Search flagged bills"
          placeholder="Bill, supplier or issue"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <select aria-label="Flag or decision" value={filter} onChange={(e) => choose(e.target.value)}>
          {['All flags', 'Open', 'Review', 'Hold', 'Block', 'Approved', 'For return'].map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
        <select aria-label="Due date filter" value={deadline} onChange={(e) => when(e.target.value)}>
          {['Any due date', 'Past due date', 'Today or next 7 days'].map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
      </div>
      {!rows.length && <p>No bills match these filters.</p>}
      {rows.map((r) => {
        const v = d.batch!.entries[r.id].reading
        const event =
          d.history.find((e) => e.returned === r.id || e.payments?.some((p) => p.id === r.id)) ??
          d.history.findLast((e) => e.kind === 'checked' || e.kind === 'policy')
        return (
          <div className="event between flagRow" key={r.id}>
            <div>
              <b>
                {v.number.v ?? 'Unknown'} · {v.vendor.v ?? 'Unknown supplier'}
              </b>
              <p>
                {r.status} · {reasons(r)}
              </p>
              <small>
                Due {v.due.v ?? 'unknown'} · {outcome(d, r)} {event && '· ' + stamp(event.at)}
              </small>
            </div>
            <div className="reportButtons">
              <button className="secondary" onClick={() => inspect(r.id)}>
                View bill
              </button>
              <Share d={d} rows={[r]} contact />
            </div>
          </div>
        )
      })}
    </section>
  )
}
export function History({ d, change }: { d: Desk; change: (id: string) => void }) {
  return (
    <section className="surface section">
      <h2>All runs</h2>
      <p>Open a run to see its flags, decisions and downloads. Earlier runs are read-only.</p>
      {d.summaries?.map((s, i) => (
        <div key={s.run} className="event between">
          <div>
            <b>
              {stamp(s.at)} · {s.run.slice(0, 8)}
            </b>
            {s.title && <p className="reviewHistory">{s.title}</p>}
            <p>
              {i === 0 ? 'Current' : 'Archived'} ·{' '}
              {s.failed
                ? 'Import failed'
                : s.count +
                  (s.count === 1 ? ' bill · ' : ' bills · ') +
                  s.flagged +
                  ' flagged · ' +
                  s.approved +
                  ' approved'}
            </p>
          </div>
          <button className="secondary" onClick={() => change(s.run)}>
            Open run
          </button>
        </div>
      ))}
    </section>
  )
}
