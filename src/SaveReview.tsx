import { useRef, useState } from 'react'
import { FileCheck2, Check, Plus, X } from 'lucide-react'
import { AccountForm } from './Account'
import { get, upload } from './api'
import type { Desk } from '../shared/desk'
import { reviewedFields, type Review } from '../shared/review'

export type ReviewedFile = { file: File; fields: Review; text: string; note: string }
export type ReviewContext = { desk?: Desk; onSaved?: () => Promise<void> }
const templates = {
  'orders.csv': 'gstin,po,description,open,rate,receipt',
  'suppliers.csv': 'gstin,vendor,account,ifsc,phone',
  'debits.csv': 'gstin,number,total,date',
}
const names = Object.keys(templates) as (keyof typeof templates)[]
export default function SaveReview({
  results,
  desk,
  onSaved,
  initialRecords = [],
  lock,
  disabled,
}: ReviewContext & {
  results: ReviewedFile[]
  initialRecords?: File[]
  lock: (v: boolean) => void
  disabled: boolean
}) {
  const [session, setSession] = useState(desk)
  const [signup, setSignup] = useState(false)
  const [showLogin, login] = useState(false)
  const [records, setRecords] = useState(initialRecords)
  const [confirmed, confirm] = useState<ReviewedFile[]>()
  const [error, fail] = useState('')
  const [working, setWorking] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const missing = names.filter((name) => !records.some((r) => r.name.toLowerCase() === name))
  const incomplete = results.filter((r) => reviewedFields(r.fields).issues.length)
  async function signIn() {
    const state = await get<Desk>('desk')
    if (state.member) {
      setSession(state)
      login(false)
    } else login(true)
  }
  function attach(next: File[]) {
    const updated = [...records]
    for (const file of next) {
      const name = file.name.toLowerCase()
      if (!Object.hasOwn(templates, name) || !file.size) {
        fail('Choose orders.csv, suppliers.csv or debits.csv with column headers.')
        return
      }
      const i = updated.findIndex((f) => f.name.toLowerCase() === name)
      if (i >= 0) updated[i] = file
      else updated.push(file)
    }
    fail('')
    confirm(undefined)
    setRecords(updated)
  }
  async function run(task: () => Promise<void>) {
    fail('')
    setWorking(true)
    lock(true)
    try {
      await task()
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Could not save this review. Please try again.')
    } finally {
      lock(false)
      setWorking(false)
    }
  }
  async function examples() {
    const original = await fetch('/example-bill.pdf')
    const [a, b] = await Promise.all([original.arrayBuffer(), results[0].file.arrayBuffer()])
    const bytes = new Uint8Array(b)
    if (
      !original.ok ||
      a.byteLength !== b.byteLength ||
      !new Uint8Array(a).every((v, i) => bytes[i] === v)
    )
      throw Error('Example records work only with the original Vouch example PDF.')
    attach(
      await Promise.all(
        names.map(async (name) => {
          const res = await fetch('/examples/' + name)
          if (!res.ok) throw Error('Could not open the example records.')
          return new File([await res.blob()], name, { type: 'text/csv' })
        }),
      ),
    )
  }
  async function save() {
    if (!session?.member || confirmed !== results) return
    const files = await upload([...results.map((r) => r.file), ...records])
    await get('review', {
      username: session.by,
      revision: session.revision,
      confirmed: true,
      bills: results.map((r, i) => ({ file: files[i], review: r.fields })),
      records: files.slice(results.length),
    })
    if (onSaved) await onSaved()
    else location.replace('#desk')
  }
  return (
    <section className="reviewSave">
      <h2>Save and check bills</h2>
      {!session?.member ? (
        <>
          <p>
            Keep your edits while signing in. Save the originals and reviewed details to your history, or
            add records for payment checks.
          </p>
          {showLogin ? (
            <div className="account">
              <h3>{signup ? 'Create an account' : 'Sign in to save'}</h3>
              <AccountForm key={String(signup)} signup={signup} done={signIn} />
              <button className="link after" onClick={() => setSignup(!signup)}>
                {signup ? 'Already registered? Sign in' : 'New to Vouch? Sign up'}
              </button>
            </div>
          ) : (
            <button
              className="primary"
              disabled={working}
              onClick={() =>
                run(async () => {
                  await get('session', {})
                  await signIn()
                })
              }
            >
              Continue to payment checks
            </button>
          )}
        </>
      ) : (
        <>
          <p>
            Save bills on hold now, or add your three records to check orders, prices, receipts, supplier
            details and previous debits.
          </p>
          <input
            hidden
            type="file"
            accept=".csv"
            multiple
            ref={picker}
            aria-label="Choose payment records"
            onChange={(e) => {
              attach(Array.from(e.target.files ?? []))
              e.target.value = ''
            }}
          />
          <button className="secondary" disabled={disabled} onClick={() => picker.current?.click()}>
            <Plus /> Add records
          </button>
          {results.length === 1 && results[0].fields.number === 'INV-2291' && !records.length && (
            <button className="link after row" disabled={disabled} onClick={() => run(examples)}>
              Use example records
            </button>
          )}
          <div className="recordList">
            {names.map((name) => {
              const present = !missing.includes(name)
              return (
                <div key={name} className="between">
                  <span className="row">
                    {present ? <Check size={16} /> : <FileCheck2 size={16} />}
                    {name}
                  </span>
                  {present ? (
                    <button
                      aria-label={'Remove ' + name}
                      disabled={disabled}
                      className="link row"
                      onClick={() => {
                        setRecords(records.filter((r) => r.name.toLowerCase() !== name))
                        confirm(undefined)
                        fail('')
                      }}
                    >
                      Remove <X size={15} />
                    </button>
                  ) : (
                    <a
                      className="link"
                      href={
                        'data:text/csv;charset=utf-8,' + encodeURIComponent(templates[name] + '\r\n')
                      }
                      download={name}
                    >
                      Template
                    </a>
                  )}
                </div>
              )
            })}
          </div>
          <p className="reviewHelp">
            Use dates like 2026-12-31. Keep leading zeros in accounts. If there were no debits, use the
            header-only debits.csv template.
          </p>
          {records.length > 0 && missing.length > 0 && (
            <p role="status">Add {missing.join(', ')} or remove the other records to save on hold.</p>
          )}
          {records.length > 0 && incomplete.length > 0 && (
            <p role="status">
              Complete the highlighted details in {incomplete.map((r) => r.file.name).join(', ')} before
              running all checks.
            </p>
          )}
          <p>
            Saving sends the originals, reviewed details and selected records to <b>{session.by}</b>’s
            Vouch account. No AI service receives them.{' '}
            {session.runs.length > 0
              ? 'This creates a new run and keeps the current one read-only in history.'
              : ''}
          </p>
          <label className="confirmReview">
            <input
              type="checkbox"
              disabled={disabled}
              checked={confirmed === results}
              onChange={(e) => confirm(e.target.checked ? results : undefined)}
            />
            I’ve compared the details with the original bills.
          </label>
          <button
            className="primary"
            onClick={() => run(save)}
            disabled={
              disabled ||
              working ||
              confirmed !== results ||
              !!(records.length && (missing.length || incomplete.length))
            }
          >
            {working ? 'Working…' : records.length ? 'Run all checks' : 'Save to history'}
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="alert">
          {error}
        </p>
      )}
    </section>
  )
}
