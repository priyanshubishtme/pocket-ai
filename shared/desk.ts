import type { Batch, Policy, Source, Result } from './model'
export type Payment = {
  id: number
  invoice: string
  payee: string
  account: string
  ifsc: string
  amount: number
  on: string
  hash: string
}
export type Event = {
  kind: 'queued' | 'checked' | 'failed' | 'policy' | 'approved' | 'returned' | 'exported'
  run: string
  by: string
  at: string
  reviewed?: boolean
  files?: Source[]
  batch?: Batch
  error?: string
  policy?: Policy
  payments?: Payment[]
  returned?: number
  format?: string
  results?: Result[]
}
export type Desk = {
  revision: number
  run: string
  member?: boolean
  summaries?: {
    run: string
    at: string
    title?: string
    count: number
    flagged: number
    approved: number
    failed: boolean
  }[]
  demo: boolean
  by: string
  connected: boolean
  policy: Policy
  batch?: Batch
  error?: string
  pending: boolean
  rows: Result[]
  payments: Payment[]
  returned: number[]
  history: Event[]
  runs: string[]
}
export type Action =
  | { kind: 'approve'; ids: number[]; on: string }
  | { kind: 'return'; id: number }
  | { kind: 'policy'; policy: Policy }
export function outstanding(d: Desk, r: Result) {
  return !d.returned.includes(r.id) && !d.payments.some((p) => p.id === r.id)
}
