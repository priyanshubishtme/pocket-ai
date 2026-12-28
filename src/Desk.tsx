import { useEffect, useState, useRef } from 'react'
import {
  UploadCloud,
  Download,
  ArrowRight,
  Check,
  Search,
  Plus,
  Settings2,
  LoaderCircle,
  LogOut,
  FileArchive,
  FileDown,
  FolderOpen,
  RefreshCw,
  ChevronLeft,
} from 'lucide-react'
import { Share, Flags, History, stamp } from './Reports'
import BillUpload, { Selected } from './BillUpload'
import LocalResults from './LocalResults'
import type { ReviewedFile } from './SaveReview'
import type { Source } from '../shared/model'
import { Brand, Modal } from './common'
import { Badge, Invoice } from './Invoice'
import { call, get, download, upload } from './api'
import { outstanding, type Desk as State, type Action } from '../shared/desk'
import { inr, rupees, type Result } from '../shared/model'
import './desk.css'

const date = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' })
type Session = { demo: boolean; privateAvailable: boolean }
const tabs = ['Review queue', 'Payment run', 'Audit log', 'Flag log', 'History']
const labels = {
  queued: 'Files received',
  checked: 'Checks completed',
  failed: 'Import failed',
  approved: 'Payment approved',
  returned: 'Marked for return',
  policy: 'Thresholds changed',
  exported: 'File exported',
}

export default function Desk({ sample }: { sample: boolean }) {
  const [d, setDesk] = useState<State>()
  const [available, enable] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, fail] = useState('')
  const [notice, tell] = useState('')
  const [panel, open] = useState('')
  const [tab, select] = useState(0)
  const [filter, filterBy] = useState('Exceptions')
  const [search, searchFor] = useState('')
  const [selected, pick] = useState<number>()
  const [ids, choose] = useState<number[]>([])
  const [files, attach] = useState<File[]>([])
  const [on, schedule] = useState(date)
  const [savedReview, resume] = useState<{ results: ReviewedFile[]; files: File[]; refs: File[] }>()
  const started = useRef(false)
  const input = useRef<HTMLInputElement>(null)
  const folder = useRef<HTMLInputElement>(null)
  const invoiceList = useRef<HTMLDivElement>(null)
  const filterControl = useRef<HTMLSelectElement>(null)
  const restoreQueueFocus = useRef<number | null | undefined>(undefined)
  function reset() {
    select(0)
    filterBy('Exceptions')
    searchFor('')
    pick(undefined)
    attach([])
    resume(undefined)
    open('')
    fail('')
    tell('')
  }
  async function refresh(selectedRun?: string) {
    const state = await get<State>(selectedRun ? 'desk?run=' + selectedRun : 'desk')
    setDesk(state)
    if (state.batch?.entries[0]?.review && state.rows.every((r) => r.status === 'Pass')) filterBy('All')
    return state
  }
  async function run(task: () => Promise<unknown>) {
    setBusy(true)
    fail('')
    tell('')
    try {
      await task()
    } catch (err) {
      fail(err instanceof Error ? err.message : 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }
  async function session(options: object = {}, auto = false) {
    const s = await get<Session>('session', options)
    enable(s.privateAvailable)
    if (auto && !s.demo) {
      open('Switch to demo')
      return refresh()
    }
    reset()
    const state = await refresh()
    if (auto && !state.run) await start(state)
  }
  useEffect(() => {
    if (!started.current) {
      started.current = true
      void run(() => session({}, sample))
    }
  }, [])
  useEffect(() => {
    if (!d?.pending || error) return
    const t = setTimeout(() => void run(refresh), 1500)
    return () => clearTimeout(t)
  }, [d, error])
  useEffect(() => {
    const id = restoreQueueFocus.current
    if (id === undefined) return
    restoreQueueFocus.current = undefined
    if (tab !== 0) return
    const target = invoiceList.current?.querySelector<HTMLButtonElement>(`[data-invoice="${id}"]`)
    const control = target ?? filterControl.current
    control?.focus()
  }, [d, tab])
  async function start(state: State, inputs?: File[]) {
    await call('import', { revision: state.revision, files: inputs ? await upload(inputs) : undefined })
    reset()
    await refresh()
  }
  async function saved() {
    reset()
    await refresh()
    filterBy('All')
    tell('Saved in History. Review the checks before approving a payment.')
    window.scrollTo(0, 0)
  }
  async function reopen(state: State) {
    async function original(source: Source) {
      const res = await call('file/' + source.hash)
      return new File([await res.blob()], source.name, { type: source.type })
    }
    const batch = state.batch!
    const results = await Promise.all(
      batch.entries.map(async (e) => ({
        fields: e.review!,
        file: await original(e.source),
        text: '',
        note: 'Saved review',
      })),
    )
    const refs = await Promise.all(batch.references.map(original))
    resume({ results, files: results.map((r) => r.file), refs })
    open('Continue review')
  }
  async function submit(action: Action) {
    await call('action', { revision: d!.revision, run: d!.run, action })
    open('')
    const updated = await refresh()
    if (tab === 0 && action.kind !== 'policy' && updated.run === d!.run) {
      const id = action.kind === 'return' ? action.id : action.ids[0]
      const index = list.findIndex((item) => item.id === id)
      const next = list[index + 1] ?? list[index - 1]
      // On narrow screens the list and detail are separate views.
      pick(window.innerWidth > 800 ? next?.id : undefined)
      restoreQueueFocus.current = next?.id ?? null
    }
    tell(
      action.kind === 'policy'
        ? 'Thresholds saved. Checks have been rerun.'
        : action.kind === 'return'
          ? 'Marked for return. Contact the supplier separately.'
          : 'Approval recorded in the payment run.',
    )
  }
  function confirm(rows: Result[]) {
    choose(rows.map((r) => r.id))
    schedule(date())
    open('Confirm approval')
  }
  function close() {
    if (!busy) {
      open('')
      attach([])
      fail('')
    }
  }
  const message = error && (
    <div role="alert" className="alert">
      {error}{' '}
      <button className="link" onClick={() => location.reload()}>
        Reload desk
      </button>
    </div>
  )
  const wait = (
    <div className="waiting" role="status">
      <LoaderCircle className="spin" />
      <h2>{d?.pending ? 'Reading invoices and checking the numbers…' : 'Opening your desk…'}</h2>
      {d?.pending && <p>Large batches may take a few minutes. You can return to this tab later.</p>}
    </div>
  )
  if (!d)
    return (
      <main className="desk">
        <Brand />
        {message || wait}
      </main>
    )
  const state = d
  const archived = !!d.run && d.run !== d.runs[0]
  const queue = d.rows.filter((r) => outstanding(d, r) && r.status !== 'Pass')
  const passes = d.rows.filter((r) => outstanding(d, r) && r.status === 'Pass')
  const total = d.payments.reduce((n, p) => n + p.amount, 0)
  const list = d.rows.filter((r) => {
    const e = d.batch!.entries[r.id]
    const match = [e.source.name, e.reading.vendor.v, e.reading.number.v, e.reading.po.v]
      .join(' ')
      .toLowerCase()
      .includes(search.trim().toLowerCase())
    return (
      match &&
      (filter === 'All' ||
        (filter === 'Exceptions'
          ? queue.includes(r)
          : r.status === filter && (filter === 'Pass' || outstanding(d, r))))
    )
  })
  const row = list.find((r) => r.id === selected) ?? list[0]
  const changeFilter = (next: string) => {
    filterBy(next)
    pick(undefined)
    searchFor('')
  }
  const focusRow = (id: number) => {
    pick(id)
    tell('')
    if (window.innerWidth < 801) window.scrollTo(0, 0)
  }
  const standardImport = (
    <div className="import">
      <p>
        {d.member
          ? 'Upload invoices.csv, orders.csv, suppliers.csv and debits.csv together or in one ZIP. Each invoice row supports one item and one IGST line. Use fictional records during this pilot.'
          : d.demo
            ? 'Use the 30 sample invoices to try the complete workflow. All suppliers and accounts are fictional.'
            : 'Upload invoices with orders.csv, suppliers.csv and debits.csv. Invoice files go to the configured extraction provider.'}
      </p>
      {d.demo && (
        <button className="primary" disabled={busy} onClick={() => run(() => start(d))}>
          Load sample run <ArrowRight />
        </button>
      )}
      {(d.demo || (!d.member && !d.connected)) && (
        <a href="#reader" className="link row sampleDownload">
          Read your own PDF or photo for free
        </a>
      )}
      <a
        className="link row sampleDownload"
        href={d.member ? '/spreadsheets.zip' : '/sample.zip'}
        download
      >
        <Download size={16} /> {d.member ? 'Download four CSV examples' : 'Download sample ZIP'}
      </a>
      <p className="dateHint">
        Use YYYY-MM-DD, for example 2026-12-08 for 8 December. Bill and due dates come from the invoice.
        The debit date comes from your bank file. Choose the payment date when you approve.
      </p>
      {!d.demo && !d.member && !d.connected ? (
        <div className="alert">Connect an extraction model before uploading private invoices.</div>
      ) : (
        <>
          <input
            ref={input}
            type="file"
            multiple
            hidden
            accept={d.member ? '.csv,.zip' : '.zip,.pdf,.jpg,.jpeg,.png,.csv'}
            onChange={(e) => {
              attach(Array.from(e.target.files ?? []))
              e.target.value = ''
            }}
          />
          <input
            hidden
            type="file"
            multiple
            ref={(el) => {
              folder.current = el
              el?.setAttribute('webkitdirectory', '')
            }}
            onChange={(e) => {
              attach(Array.from(e.target.files ?? []).filter((f) => !f.name.startsWith('.')))
              e.target.value = ''
            }}
          />
          <button
            className="drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              attach(Array.from(e.dataTransfer.files))
            }}
            onClick={() => input.current?.click()}
          >
            <UploadCloud />
            <b>
              {files.length
                ? files.length + ' files selected'
                : d.demo
                  ? 'Drop the sample ZIP here or browse'
                  : 'Drop files here or browse'}
            </b>
            <small>
              {files.length
                ? files
                    .slice(0, 3)
                    .map((f) => f.name)
                    .join(', ') + (files.length > 3 ? ' and ' + (files.length - 3) + ' more' : '')
                : d.member
                  ? '4 CSV files or a ZIP · 2 MB total'
                  : 'PDF, JPG, PNG and CSV, or one ZIP · 20 MB total'}
            </small>
          </button>
          <div className="between">
            <button className="link row" disabled={busy} onClick={() => folder.current?.click()}>
              <FolderOpen size={16} /> Choose folder
            </button>
            {files.length > 0 && (
              <button className="primary" disabled={busy} onClick={() => run(() => start(d, files))}>
                Check files <ArrowRight />
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
  const importing = d.member ? (
    <BillUpload
      desk={d}
      onSaved={saved}
      connected={d.connected}
      busy={busy}
      submit={(selected) =>
        run(async () => {
          if (selected) return start(d, selected)
          const response = await fetch('/example-bill.pdf')
          if (!response.ok) throw new Error('The sample PDF could not be opened.')
          return start(d, [
            new File([await response.blob()], 'example-bill.pdf', { type: 'application/pdf' }),
          ])
        })
      }
    >
      {standardImport}
    </BillUpload>
  ) : (
    standardImport
  )
  const exportFile = (format: string) =>
    run(async () => {
      await download(d.run, d.revision, format)
      await refresh(d.run)
      tell('Your ' + (format === 'zip' ? 'audit pack' : 'payment CSV') + ' is ready.')
    })
  return (
    <main className="desk">
      <header className="deskTop">
        <div className="wrap between">
          <div className="row">
            <Brand />
            <span className="demoLabel">
              {d.demo ? 'Sample desk' : d.member ? 'My desk' : 'Private desk'}
            </span>
          </div>
          <div className="row">
            <span className="reviewer">{d.by}</span>
            {d.demo && (
              <a className="link" href="#signin">
                Sign in
              </a>
            )}
            {available && d.demo && (
              <button className="link" onClick={() => open('Private desk')}>
                Reviewer key
              </button>
            )}
            {!d.demo && (
              <button
                title="Sign out"
                aria-label="Sign out"
                className="icon"
                onClick={() => run(() => session({ reset: true }))}
              >
                <LogOut />
              </button>
            )}
            {d.batch && !archived && (
              <button className="secondary" disabled={busy} onClick={() => open('New run')}>
                <Plus /> New run
              </button>
            )}
          </div>
        </div>
      </header>
      <div className="wrap content">
        {!panel && message}
        {d.runs.length > 1 && !d.pending && (
          <div className="runSwitch between">
            <label>
              Run{' '}
              <select
                value={d.run}
                disabled={busy}
                onChange={(e) => {
                  const id = e.target.value
                  void run(async () => {
                    reset()
                    await refresh(id)
                  })
                }}
              >
                {d.runs.map((id, i) => (
                  <option key={id} value={id}>
                    {id.slice(0, 8)} · {i === 0 ? 'Current' : 'Archived'}
                  </option>
                ))}
              </select>
            </label>
            {archived && (
              <button
                className="link"
                onClick={() =>
                  run(async () => {
                    reset()
                    await refresh()
                  })
                }
              >
                Back to current run
              </button>
            )}
          </div>
        )}
        {notice && (
          <div className="notice" role="status">
            <Check size={17} />
            {notice}
            <button aria-label="Dismiss" onClick={() => tell('')}>
              ×
            </button>
          </div>
        )}
        {busy && <div className="loadingLine" role="status" aria-label="Working" />}
        {d.pending ? (
          wait
        ) : !d.batch ? (
          <div className="welcome surface">
            <div className="banner" />
            <div className="welcomeBody">
              <div className="eyebrow">Invoice review</div>
              <h1>{d.member ? 'Upload your bills' : 'Start a payment run'}</h1>
              {d.error && <div className="alert">{d.error}</div>}
              {!archived && importing}
            </div>
          </div>
        ) : (
          <>
            <div className="between title">
              <div>
                <div className="eyebrow">
                  Run {d.run.slice(0, 8)} · {d.rows.length}{' '}
                  {d.rows.length === 1 ? 'invoice' : 'invoices'}
                </div>
                <h1>{tabs[tab]}</h1>
                {d.history[0] && <div className="tiny">Imported {stamp(d.history[0].at)}</div>}
              </div>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => open('Verification settings')}
              >
                <Settings2 /> Thresholds
              </button>
            </div>
            <nav className="tabs">
              {tabs.map((t, i) => (
                <button
                  key={t}
                  aria-pressed={tab === i}
                  className={tab === i ? 'active' : ''}
                  onClick={() => {
                    select(i)
                    tell('')
                  }}
                >
                  {t} {i === 3 && <span>{d.rows.filter((r) => r.status !== 'Pass').length}</span>}{' '}
                  {i < 2 && <span>{i ? d.payments.length : queue.length}</span>}
                </button>
              ))}
            </nav>
            {tab === 3 && (
              <Flags
                d={d}
                today={date()}
                inspect={(id) => {
                  changeFilter('All')
                  select(0)
                  focusRow(id)
                }}
              />
            )}
            {tab === 4 && (
              <History
                d={d}
                change={(id) =>
                  run(async () => {
                    reset()
                    await refresh(id)
                  })
                }
              />
            )}
            {tab === 0 && (
              <>
                {d.member && d.batch.entries[0]?.review && (
                  <div className="reviewResume between">
                    <div>
                      <b>{d.batch.extractionOnly ? 'Saved on hold' : 'Reviewed with the free reader'}</b>
                      <p>
                        {d.batch.extractionOnly
                          ? 'Complete any missing details and add records to check this run for payment.'
                          : 'Open your saved details and records to create a revised run.'}
                      </p>
                    </div>
                    <button className="secondary" disabled={busy} onClick={() => run(() => reopen(d))}>
                      Continue review
                    </button>
                  </div>
                )}
                <div className="summary between">
                  <div className="statusFilters" role="group" aria-label="Filter by outcome">
                    <button
                      className="Pass"
                      aria-pressed={filter === 'Pass'}
                      onClick={() => changeFilter(filter === 'Pass' ? 'Exceptions' : 'Pass')}
                    >
                      <b>{d.rows.filter((r) => r.status === 'Pass').length} passed</b>
                    </button>
                    {(['Review', 'Hold', 'Block'] as const).map((status) => (
                      <button
                        key={status}
                        className={status}
                        aria-pressed={filter === status}
                        onClick={() => changeFilter(filter === status ? 'Exceptions' : status)}
                      >
                        {queue.filter((r) => r.status === status).length}{' '}
                        {status === 'Block' ? 'blocked' : status === 'Hold' ? 'on hold' : 'to review'}
                      </button>
                    ))}
                  </div>
                  <button className="link row" onClick={() => select(1)}>
                    {passes.length && !archived
                      ? passes.length + ' ready to approve'
                      : inr(total) + ' approved'}{' '}
                    <ArrowRight size={16} />
                  </button>
                </div>
                <div className={'workspace ' + (selected !== undefined && row ? 'reading' : '')}>
                  <aside className="surface">
                    <div className="filters">
                      <label>
                        <Search size={16} />
                        <input
                          aria-label="Search invoices"
                          placeholder="Search invoices"
                          value={search}
                          onChange={(e) => {
                            searchFor(e.target.value)
                            pick(undefined)
                          }}
                        />
                      </label>
                      <select
                        ref={filterControl}
                        aria-label="Filter invoices"
                        value={filter}
                        onChange={(e) => changeFilter(e.target.value)}
                      >
                        {['Exceptions', 'Review', 'Hold', 'Block', 'Pass', 'All'].map((f) => (
                          <option key={f}>{f}</option>
                        ))}
                      </select>
                    </div>
                    <div className="list" ref={invoiceList}>
                      {list.map((r, index) => {
                        const e = d.batch!.entries[r.id].reading
                        return (
                          <button
                            key={r.id}
                            data-invoice={r.id}
                            className={r === row ? 'chosen' : ''}
                            aria-current={r === row ? 'true' : undefined}
                            onClick={() => focusRow(r.id)}
                            onKeyDown={(e) => {
                              if (e.altKey || e.ctrlKey || e.metaKey) return
                              const offset = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
                              if (!offset) return
                              e.preventDefault()
                              const next = list[index + offset]
                              if (!next) return
                              const target =
                                offset === 1
                                  ? e.currentTarget.nextElementSibling
                                  : e.currentTarget.previousElementSibling
                              if (target instanceof HTMLElement) target.focus()
                              if (window.innerWidth > 800) focusRow(next.id)
                            }}
                          >
                            <div className="between">
                              <span>{e.number.v ?? 'Unreadable'}</span>
                              <Badge status={r.status} />
                            </div>
                            <b>{e.vendor.v ?? 'Unknown supplier'}</b>
                            <div className="between">
                              <span>
                                {!outstanding(d, r)
                                  ? d.returned.includes(r.id)
                                    ? 'For return'
                                    : 'Approved'
                                  : (r.findings[0]?.title ?? 'All checks passed')}
                              </span>
                              <strong>{e.total.v !== null ? rupees(e.total.v) : '—'}</strong>
                            </div>
                          </button>
                        )
                      })}
                      {!list.length && (
                        <div className="empty">
                          No matching invoices.{' '}
                          <button
                            className="link"
                            onClick={() => {
                              filterBy('All')
                              searchFor('')
                            }}
                          >
                            Show all
                          </button>
                        </div>
                      )}
                    </div>
                  </aside>
                  {row ? (
                    <div className="detail">
                      <button className="back link" onClick={() => pick(undefined)}>
                        <ChevronLeft size={16} /> Back to invoices
                      </button>
                      <Invoice
                        key={row.id}
                        d={d}
                        row={row}
                        disabled={busy || archived}
                        approve={() => confirm([row])}
                        sendBack={() => {
                          choose([row.id])
                          open('Mark for return')
                        }}
                      />
                    </div>
                  ) : (
                    <div className="empty">Select an invoice to see its checks.</div>
                  )}
                </div>
              </>
            )}
            {tab === 1 && (
              <section className="surface section">
                <div className="between">
                  <div>
                    <div className="eyebrow">Approved total</div>
                    <h2>{inr(total)}</h2>
                  </div>
                  {passes.length > 0 && !archived && (
                    <button className="primary" disabled={busy} onClick={() => confirm(passes)}>
                      Review {passes.length} passed {passes.length === 1 ? 'invoice' : 'invoices'}{' '}
                      <ArrowRight />
                    </button>
                  )}
                </div>
                <p>Only approved amounts appear in the CSV. Vouch never transfers money.</p>
                {d.payments.length > 0 && (
                  <div className="math">
                    <table>
                      <thead>
                        <tr>
                          <th>Payee</th>
                          <th>Invoice</th>
                          <th>Payment date</th>
                          <th>Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {d.payments.map((p) => (
                          <tr key={p.id}>
                            <td>{p.payee}</td>
                            <td>{p.invoice}</td>
                            <td>{p.on}</td>
                            <td>{inr(p.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="row exports">
                  <Share d={d} rows={d.rows.filter((r) => d.payments.some((p) => p.id === r.id))} />
                  <button
                    className="primary"
                    disabled={busy || !d.payments.length}
                    onClick={() => exportFile('csv')}
                  >
                    <FileDown /> Bank CSV
                  </button>
                  <button className="secondary" disabled={busy} onClick={() => exportFile('zip')}>
                    <FileArchive /> Audit pack
                  </button>
                </div>
              </section>
            )}
            {tab === 2 && (
              <section className="surface section">
                <div className="between">
                  <h2>Activity for this run</h2>
                  <Share d={d} rows={d.rows} />
                  <button className="secondary" disabled={busy} onClick={() => exportFile('zip')}>
                    <FileArchive /> Audit pack
                  </button>
                </div>
                {[...d.history].reverse().map((e, i) => (
                  <div key={i} className="event">
                    <b>
                      {e.reviewed ? 'Reviewed bills saved and checked' : labels[e.kind]}{' '}
                      {e.format?.toUpperCase()}{' '}
                      {e.returned !== undefined &&
                        (d.batch!.entries[e.returned].reading.number.v ??
                          d.batch!.entries[e.returned].source.name)}
                    </b>
                    <p>
                      {e.by} · {stamp(e.at)}
                    </p>
                    {e.policy && (
                      <small>
                        Price {e.policy.price}% · GST {rupees(e.policy.tax)} · No PO{' '}
                        {rupees(e.policy.noPO)} · {e.policy.approver}
                      </small>
                    )}
                    {e.payments?.map((p) => (
                      <div key={p.id}>
                        {p.invoice} · {p.payee} · {inr(p.amount)} on {p.on}
                      </div>
                    ))}
                  </div>
                ))}
              </section>
            )}
          </>
        )}
      </div>
      {panel && (
        <Modal title={panel} close={close}>
          {message}
          {panel === 'Continue review' && savedReview && (
            <div className="billUpload">
              <p>Changes are saved as a new run. The previous review stays in history.</p>
              {savedReview.files.map((file, i) => (
                <Selected
                  key={i}
                  file={file}
                  disabled={busy}
                  remove={() => {
                    const results = savedReview.results.filter((_, n) => n !== i)
                    if (!results.length) {
                      close()
                      return
                    }
                    resume({ ...savedReview, results, files: results.map((r) => r.file) })
                  }}
                />
              ))}
              <LocalResults
                desk={d}
                onSaved={saved}
                disabled={busy}
                lock={setBusy}
                files={savedReview.files}
                initial={savedReview.results}
                initialRecords={savedReview.refs}
              />
            </div>
          )}
          {panel === 'New run' && (
            <>
              <p>
                Starting a new run makes this one read-only. Its exports remain available and previously
                approved invoices will be flagged as duplicates.
              </p>
              {importing}
              {d.demo && (
                <button
                  className="link row after"
                  onClick={() => run(() => session({ reset: true }, true))}
                >
                  <RefreshCw size={15} /> Start a fresh demo session
                </button>
              )}
            </>
          )}
          {panel === 'Switch to demo' && (
            <>
              <p>Sign out of your desk to use the sample run.</p>
              <button className="primary" onClick={() => run(() => session({ reset: true }, true))}>
                Continue to demo
              </button>
            </>
          )}
          {panel === 'Private desk' && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const key = new FormData(e.currentTarget).get('key')
                void run(() => session({ key }))
              }}
            >
              <label>
                Reviewer access key
                <input name="key" type="password" required autoComplete="current-password" />
              </label>
              <button className="primary" disabled={busy}>
                Sign in
              </button>
            </form>
          )}
          {panel === 'Mark for return' && (
            <>
              <p>
                Remove {d.batch!.entries[ids[0]].source.name} from consideration for this run. No message
                will be sent.
              </p>
              <button
                className="primary"
                disabled={busy}
                onClick={() => run(() => submit({ kind: 'return', id: ids[0] }))}
              >
                Confirm return
              </button>
            </>
          )}
          {panel === 'Confirm approval' && (
            <>
              <p>
                Check each payee and amount. The payment date starts at today in India. It is separate
                from the bill’s due date. Approval is final for this run.
              </p>
              <div className="confirmList">
                {ids.map((i) => {
                  const r = d.rows[i]
                  return (
                    <div className="between" key={i}>
                      <span>
                        {r.invoice!.vendor}
                        <small>
                          {r.invoice!.number} · Due {r.invoice!.due} · ••••{' '}
                          {r.invoice!.account.slice(-4)}
                        </small>
                      </span>
                      <b>{inr(r.allowed!)}</b>
                    </div>
                  )
                })}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void run(() => submit({ kind: 'approve', ids, on }))
                }}
              >
                <label>
                  Payment date
                  <input
                    type="date"
                    value={on}
                    min={date()}
                    required
                    onChange={(e) => schedule(e.target.value)}
                  />
                </label>
                <button className="primary" disabled={busy}>
                  Confirm {inr(ids.reduce((sum, id) => sum + d.rows[id].allowed!, 0))}
                </button>
              </form>
            </>
          )}
          {panel === 'Verification settings' && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const form = new FormData(e.currentTarget)
                const policy = {
                  ...state.policy,
                  price: Number(form.get('price')),
                  tax: Number(form.get('tax')),
                  noPO: Number(form.get('noPO')),
                }
                void run(() => submit({ kind: 'policy', policy }))
              }}
            >
              <p>
                Changes are logged under {d.by}. Thresholds lock after the first decision. Bank
                discrepancies always block approval.
              </p>
              {(['price', 'tax', 'noPO'] as const).map((k, i) => (
                <label key={k}>
                  {['Price tolerance (%)', 'GST tolerance (₹)', 'No-PO limit (₹)'][i]}
                  <input
                    name={k}
                    type="number"
                    min="0"
                    step=".01"
                    max={k === 'noPO' ? 1e10 : 100}
                    defaultValue={d.policy[k]}
                    required
                    disabled={archived || !!(d.payments.length + d.returned.length)}
                  />
                </label>
              ))}
              <p>No-PO approver · {d.policy.approver}</p>
              <button
                disabled={busy || archived || !!(d.payments.length + d.returned.length)}
                className="primary"
              >
                Save and recheck
              </button>
            </form>
          )}
        </Modal>
      )}
    </main>
  )
}
