import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Camera, Files, FileText, ScanLine, Sheet, X, Plus } from 'lucide-react'
import type { ReviewContext } from './SaveReview'
import LocalResults from './LocalResults'
import './billUpload.css'

const records = ['orders.csv', 'suppliers.csv', 'debits.csv']
export function Selected({
  file,
  remove,
  disabled,
}: {
  file: File
  remove: () => void
  disabled: boolean
}) {
  const [url, set] = useState('')
  const photo = /\.(png|jpe?g)$/i.test(file.name)
  const csv = /\.csv$/i.test(file.name)
  useEffect(() => {
    if (csv) return
    const type = photo ? (/\.png$/i.test(file.name) ? 'image/png' : 'image/jpeg') : 'application/pdf'
    const resource = URL.createObjectURL(file.slice(0, file.size, type))
    set(resource)
    return () => URL.revokeObjectURL(resource)
  }, [file, csv, photo])
  return (
    <div className="billFile">
      {photo && url ? <img src={url} alt="Bill preview" /> : csv ? <Sheet /> : <FileText />}
      <div>
        <b>{file.name}</b>
        <small>
          {Math.ceil(file.size / 1024)} KB{' '}
          {url && (
            <a className="link" href={url} target="_blank" rel="noopener noreferrer">
              Preview
            </a>
          )}
        </small>
      </div>
      <button className="icon" disabled={disabled} aria-label={'Remove ' + file.name} onClick={remove}>
        <X />
      </button>
    </div>
  )
}

export default function BillUpload({
  connected,
  busy: externalBusy,
  submit,
  children,
  desk,
  onSaved,
}: ReviewContext & {
  connected: boolean
  busy: boolean
  submit?: (files: File[]) => void
  children?: ReactNode
}) {
  const [reading, lock] = useState(false)
  const busy = externalBusy || reading
  const [sheet, mode] = useState(false)
  const [files, set] = useState<File[]>([])
  const [error, fail] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const refs = useRef<HTMLInputElement>(null)
  function append(items: FileList | null) {
    if (!items?.length || busy) return
    const next = [...files, ...Array.from(items)]
    if (
      next.some(
        (f) =>
          !f.size ||
          (!/\.(pdf|jpe?g|png)$/i.test(f.name) &&
            (!connected || !records.includes(f.name.toLowerCase()))),
      )
    ) {
      fail(
        'Choose a non-empty PDF, JPG or PNG.' +
          (children ? ' Use the Spreadsheets tab for invoices.csv.' : ''),
      )
      return
    }
    if (next.length > 64 || next.reduce((sum, f) => sum + f.size, 0) > 20 * 1024 * 1024) {
      fail('Choose up to 64 files totalling 20 MB or less.')
      return
    }
    if (new Set(next.map((f) => f.name.toLowerCase())).size !== next.length) {
      fail('A file with that name is already selected. Remove it or rename the new file.')
      return
    }
    set(next)
    fail('')
  }
  const bills = files.filter((f) => !/\.csv$/i.test(f.name)).length
  const missing = records.filter((name) => !files.some((f) => name === f.name.toLowerCase()))
  const incomplete = missing.length > 0 && missing.length < 3
  return (
    <div className="billUpload">
      {children && (
        <div className="billModes" role="group" aria-label="Upload type">
          <button disabled={busy} aria-pressed={!sheet} onClick={() => mode(false)}>
            <Files size={17} /> PDF or photo
          </button>
          <button disabled={busy} aria-pressed={sheet} onClick={() => mode(true)}>
            <Sheet size={17} /> Spreadsheets
          </button>
        </div>
      )}
      {sheet ? (
        children
      ) : (
        <>
          <p>Choose one bill per file. Include all pages of a bill in the same PDF.</p>
          <input
            ref={input}
            aria-label="Select bills"
            type="file"
            multiple
            hidden
            accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
            onChange={(e) => {
              append(e.target.files)
              e.target.value = ''
            }}
          />
          <input
            ref={camera}
            aria-label="Photograph a bill"
            type="file"
            capture="environment"
            hidden
            accept="image/jpeg,image/png"
            onChange={(e) => {
              append(e.target.files)
              e.target.value = ''
            }}
          />
          <button
            className="drop"
            disabled={busy}
            onClick={() => input.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              append(e.dataTransfer.files)
            }}
          >
            <ScanLine size={30} />
            <b>{bills ? 'Add another bill' : 'Choose or drop bills here'}</b>
            <small>PDF, JPG or PNG · 20 MB total</small>
          </button>
          <div className="billOptions">
            <button className="link row" disabled={busy} onClick={() => camera.current?.click()}>
              <Camera size={17} />
              Take a photo
            </button>
            {connected && (
              <>
                <input
                  aria-label="Add reference files"
                  ref={refs}
                  type="file"
                  hidden
                  multiple
                  accept=".csv"
                  onChange={(e) => {
                    append(e.target.files)
                    e.target.value = ''
                  }}
                />
                <button className="link row" disabled={busy} onClick={() => refs.current?.click()}>
                  <Plus size={16} />
                  Add records
                </button>
              </>
            )}
          </div>
          {files.map((f, i) => (
            <Selected
              key={f.name}
              file={f}
              disabled={busy}
              remove={() => {
                set(files.filter((_, n) => n !== i))
                fail('')
              }}
            />
          ))}
          {error && (
            <div className="alert" role="alert">
              {error}
            </div>
          )}
          {connected && submit ? (
            <>
              <p className="dateHint">
                {incomplete
                  ? 'Add ' + missing.join(', ') + ' or remove the reference files.'
                  : 'You can read bills alone. For payment checks, include orders.csv, suppliers.csv and debits.csv.'}
              </p>
              <p>
                When you continue, Vouch saves your files and sends the bills to the AI provider for
                extraction. Check the results against the originals.
              </p>
              <button
                className="primary"
                disabled={!bills || busy || incomplete}
                onClick={() => submit(files)}
              >
                <ScanLine />
                {busy ? 'Uploading…' : bills === 1 ? 'Read bill' : 'Read bills'}
              </button>
            </>
          ) : (
            <>
              <LocalResults desk={desk} onSaved={onSaved} files={files} disabled={busy} lock={lock} />
              {files.length === 0 && (
                <button
                  className="link row after"
                  disabled={busy}
                  onClick={async () => {
                    lock(true)
                    fail('')
                    try {
                      const response = await fetch('/example-bill.pdf')
                      if (!response.ok) throw Error()
                      set([
                        new File([await response.blob()], 'example-bill.pdf', {
                          type: 'application/pdf',
                        }),
                      ])
                    } catch {
                      fail('Could not open the example. Please try again.')
                    } finally {
                      lock(false)
                    }
                  }}
                >
                  <FileText size={16} />
                  Try a sample PDF
                </button>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}
