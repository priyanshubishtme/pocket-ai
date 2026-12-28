import { randomUUID } from 'node:crypto'
import { defaults, type Source, type Batch, type Invoice } from '../shared/model'
import { outstanding, type Event, type Desk, type Action } from '../shared/desk'
import { verify } from '../shared/verify'
import { InputError, configured } from './extract'
import { ingest } from './import'
import { query } from './store'

export type User = { desk: string; by: string; demo: boolean; member?: boolean }
export class Conflict extends Error {}
export async function append(desk: string, revision: number, event: Event) {
  const rows = await query(
    'INSERT INTO vouch_events VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING revision',
    desk,
    revision + 1,
    event.kind,
    JSON.stringify(event),
  )
  if (!rows.length) throw new Conflict('This desk changed. Reload to review the latest amounts.')
}
export async function events(desk: string): Promise<Event[]> {
  const rows = await query('SELECT payload FROM vouch_events WHERE desk=$1 ORDER BY revision', desk)
  return rows.map((row) => JSON.parse(String(row.payload)))
}
export function view(user: User, events: Event[], selected?: string): Desk {
  const runs = events
    .filter((e) => e.kind === 'queued' || e.reviewed)
    .map((e) => e.run)
    .reverse()
  const run = selected ?? runs[0] ?? ''
  const current = events.filter((e) => e.run === run)
  const batch = current.find((e) => e.batch)?.batch
  const error = current.find((e) => e.error)?.error
  const policy = current.findLast((e) => e.policy)?.policy ?? { ...defaults, approver: user.by }
  const rows = current.findLast((e) => e.results)?.results ?? []
  return {
    run,
    runs,
    member: user.member,
    summaries: events
      .filter((e) => e.kind === 'queued' || e.reviewed)
      .reverse()
      .map((e) => {
        const items = events.filter((item) => item.run === e.run)
        const checked = items.findLast((item) => item.results)
        return {
          run: e.run,
          at: e.at,
          title: e.reviewed
            ? e.batch?.entries
                .map(({ review }) => [review?.supplier, review?.number].filter(Boolean).join(' · '))
                .filter(Boolean)
                .join(', ')
                .slice(0, 180)
            : undefined,
          count: checked?.results?.length ?? 0,
          flagged: checked?.results?.filter((r) => r.status !== 'Pass').length ?? 0,
          approved: items.flatMap((item) => item.payments ?? []).length,
          failed: items.some((item) => item.kind === 'failed'),
        }
      }),
    by: user.by,
    revision: events.length,
    demo: user.demo,
    connected: configured(),
    policy,
    batch,
    error,
    rows,
    pending: current.length > 0 && !batch && !error,
    payments: current.flatMap((e) => e.payments ?? []),
    returned: current.flatMap((e) => e.returned ?? []),
    history: current.map(({ batch, files, results, ...item }) => item),
  }
}
function check(
  events: Event[],
  batch: NonNullable<Event['batch']>,
  policy: Desk['policy'],
  run: string,
) {
  const approved: Invoice[] = []
  for (const e of events) {
    if (e.run === run || !e.payments) continue
    const rows = events.findLast((other) => other.run === e.run && other.results)?.results
    for (const p of e.payments) {
      const invoice = rows?.[p.id].invoice
      if (invoice) approved.push(invoice)
    }
  }
  return verify(batch, policy, approved)
}
// A reviewed run is already structured. Store evidence and the server's checks together in one revision.
export async function saveReview(user: User, revision: number, files: Source[], batch: Batch) {
  const existing = await events(user.desk)
  const state = view(user, existing)
  if (!user.member || state.pending) throw new InputError('Open a personal desk with no pending run.')
  if (revision !== state.revision)
    throw new Conflict('This desk changed. Reopen your current run before saving.')
  const run = randomUUID()
  const results = check(existing, batch, state.policy, run)
  await append(user.desk, revision, {
    kind: 'checked',
    reviewed: true,
    files,
    policy: state.policy,
    run,
    by: user.by,
    at: new Date().toISOString(),
    batch,
    results,
  })
  return { run }
}
export async function queue(user: User, revision: number, files: Source[]) {
  const existing = await events(user.desk)
  const state = view(user, existing)
  if (state.pending) throw new InputError('A run is still being processed.')
  const run = randomUUID()
  await append(user.desk, revision, {
    kind: 'queued',
    files,
    policy: state.policy,
    run,
    by: user.by,
    at: new Date().toISOString(),
  })
}
export async function processNext() {
  const [job] = await query(
    "SELECT desk,revision,payload FROM vouch_events e WHERE kind='queued' AND NOT EXISTS (SELECT 1 FROM vouch_events n WHERE n.desk=e.desk AND n.revision>e.revision) LIMIT 1",
  )
  if (!job) return false
  const { run, files, policy } = JSON.parse(String(job.payload)) as Required<Event>
  const desk = String(job.desk)
  let outcome: Event
  try {
    const batch = await ingest(files, desk.startsWith('member-'))
    const results = check(await events(desk), batch, policy, run)
    outcome = { kind: 'checked', run, by: 'Vouch', at: new Date().toISOString(), batch, results }
  } catch (e) {
    outcome = {
      kind: 'failed',
      run,
      by: 'Vouch',
      at: new Date().toISOString(),
      error:
        e instanceof InputError
          ? e.message
          : 'Unable to read this batch. Check the documents and try again.',
    }
  }
  try {
    await append(desk, Number(job.revision), outcome)
  } catch (e) {
    if (!(e instanceof Conflict)) throw e
  }
  return true
}
export function decide(user: User, events: Event[], action: Action): Event {
  const state = view(user, events)
  if (!state.batch) throw new InputError('Open a checked run first.')
  const base = { run: state.run, by: user.by, at: new Date().toISOString() }
  if (action.kind === 'policy') {
    if (action.policy.approver !== state.policy.approver)
      throw new InputError('Only the assigned reviewer can approve invoices without a purchase order.')
    if (state.payments.length || state.returned.length)
      throw new InputError('This run already has decisions. Start a new run to change thresholds.')
    return {
      ...base,
      kind: 'policy',
      policy: action.policy,
      results: check(events, state.batch, action.policy, state.run),
    }
  }
  function get(id: number) {
    const row = state.rows[id]
    if (!row || !outstanding(state, row)) throw new InputError('This invoice is unavailable.')
    return row
  }
  if (action.kind === 'return') {
    get(action.id)
    return { ...base, kind: 'returned', returned: action.id }
  }
  if (!action.ids.length || new Set(action.ids).size !== action.ids.length)
    throw new InputError('Choose distinct invoices.')
  if (action.on < new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' }))
    throw new InputError('Choose today or a later payment date.')
  const payments = action.ids.map((id) => {
    const { invoice, allowed, status } = get(id)
    if (
      !invoice ||
      !allowed ||
      !['Review', 'Pass'].includes(status) ||
      (action.ids.length > 1 && status !== 'Pass')
    )
      throw new InputError('This amount cannot be approved.')
    if (invoice.po === 'NONE' && user.by !== state.policy.approver)
      throw new InputError('Only ' + state.policy.approver + ' can approve this invoice.')
    return {
      id,
      invoice: invoice.number,
      payee: invoice.vendor,
      account: invoice.account,
      ifsc: invoice.ifsc,
      amount: allowed,
      on: action.on,
      hash: state.batch!.entries[id].source.hash,
    }
  })
  return { ...base, kind: 'approved', payments }
}
