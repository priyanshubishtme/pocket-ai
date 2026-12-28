import { useEffect, useRef, useState } from 'react'
import { Download, ScanLine, ShieldCheck } from 'lucide-react'
import { billFields, labels, type BillFields } from './billFields'
import { readDocument } from './localReader'

type Result = { file: File; fields: BillFields; text: string; note: string }
const keys = Object.keys(labels) as (keyof BillFields)[]
function download(results: Result[]) {
  const csv = (values: string[]) =>
    values.map((value) => '"' + value.replaceAll('"', '""').replace(/^\s*[=+@-]/, "'$&") + '"').join(',')
  const content = [
    csv(['File', ...Object.values(labels)]),
    ...results.map((r) => csv([r.file.name, ...keys.map((k) => r.fields[k])])),
  ].join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\uFEFF', content], { type: 'text/csv;charset=utf-8' }))
  a.download = 'bill-summary.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}

export default function LocalResults({
  files,
  disabled,
  lock,
}: {
  files: File[]
  disabled: boolean
  lock: (busy: boolean) => void
}) {
  const [results, save] = useState<Result[]>([])
  const [status, progress] = useState('')
  const [errors, fail] = useState<string[]>([])
  const active = useRef<AbortController | null>(null)
  const area = useRef<HTMLDivElement>(null)
  useEffect(() => () => active.current?.abort(), [])
  useEffect(() => {
    save((prev) => prev.filter((r) => files.includes(r.file)))
    fail([])
  }, [files])
  const unread = files.filter((f) => !results.some((r) => r.file === f))
  async function read() {
    const controller = new AbortController()
    active.current = controller
    const { signal } = controller
    lock(true)
    fail([])
    try {
      for (const [i, file] of unread.entries()) {
        if (signal.aborted) break
        const update = (msg: string) => {
          if (!signal.aborted) progress(i + 1 + ' of ' + unread.length + ' · ' + msg)
        }
        update('Opening bill…')
        try {
          const { text, scanned, pages } = await readDocument(file, update, signal)
          if (signal.aborted) break
          const note =
            (scanned ? 'Scanned text' : 'PDF text') + ' · ' + pages + (pages === 1 ? ' page' : ' pages')
          save((prev) => [...prev, { file, text, fields: billFields(text), note }])
        } catch (err) {
          if (signal.aborted) break
          const message =
            err instanceof RangeError
              ? err.message
              : err instanceof Error && err.name === 'PasswordException'
                ? 'Use an unlocked PDF.'
                : 'Could not read the text. Try a sharper, upright photo or a PDF with selectable text.'
          fail((prev) => [...prev, file.name + ' — ' + message])
        }
      }
    } finally {
      if (active.current === controller) {
        active.current = null
        progress('')
        lock(false)
        requestAnimationFrame(() => {
          const panel = area.current
          if (panel)
            (panel.querySelector('.alert, .readHeading') ?? panel).scrollIntoView({ block: 'start' })
        })
      }
    }
  }
  return (
    <div className="localResults" ref={area}>
      <p>
        <ShieldCheck size={17} /> <b>Free on this device</b>
      </p>
      <p>
        Use clear, printed English bills, up to 12 pages per PDF. Your files stay in this browser. The
        first scan may take a minute.
      </p>
      {status ? (
        <div className="between">
          <span role="status">{status}</span>
          <button
            className="link"
            onClick={() => {
              active.current?.abort()
              active.current = null
              progress('')
              lock(false)
            }}
          >
            Cancel
          </button>
        </div>
      ) : (
        (!results.length || unread.length > 0) && (
          <button className="primary" disabled={!files.length || disabled} onClick={read}>
            <ScanLine />
            {results.length ? 'Read remaining bills' : files.length > 1 ? 'Read bills' : 'Read bill'}
          </button>
        )
      )}
      {errors.map((e) => (
        <div className="alert" role="alert" key={e}>
          {e}
        </div>
      ))}
      {results.length > 0 && (
        <>
          <div className="readHeading">
            <h2>Check the details</h2>
            <p>
              Compare with the original and correct any mistakes. Download your summary before switching
              tabs or leaving. These results stay out of payment runs.
            </p>
          </div>
          {results.map((r, i) => (
            <details key={r.file.name} open={i === 0} className="localBill">
              <summary>
                {r.file.name}
                <small>{r.note}</small>
              </summary>
              <div className="localFields">
                {keys.map((k) => (
                  <label key={k}>
                    {labels[k]}
                    <input
                      autoComplete="off"
                      placeholder="Check original"
                      value={r.fields[k]}
                      onChange={(e) => {
                        const v = e.target.value
                        save((prev) =>
                          prev.map((row, n) =>
                            n === i ? { ...row, fields: { ...row.fields, [k]: v } } : row,
                          ),
                        )
                      }}
                    />
                  </label>
                ))}
              </div>
              <details>
                <summary>Full text and line items</summary>
                <pre>{r.text}</pre>
              </details>
            </details>
          ))}
          <button className="primary" disabled={!!status} onClick={() => download(results)}>
            <Download /> Download summary CSV
          </button>
        </>
      )}
    </div>
  )
}
