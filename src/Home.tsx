import { useState, useEffect } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  ClipboardCheck,
  ReceiptText,
  CircleAlert,
  Play,
  Menu,
  Plus,
  Pause,
  Files,
  Calculator,
  ShieldCheck,
  FileDown,
} from 'lucide-react'
import { Brand, Modal } from './common'

const tour = [
  [
    Files,
    'Start with the documents',
    'Add invoices and your order, supplier and bank records. The sample run includes 30 invoices, with 12 that pass every check.',
    '30 invoices',
    '12 pass · 18 exceptions',
  ],
  [
    Calculator,
    'Check the numbers',
    'Sharma Industrial Supplies billed 44 pieces at ₹2,480 each. The order covers 40. Vouch limits approval to those 40 pieces, including GST.',
    '44 billed · 40 ordered',
    '₹1,17,056 eligible',
  ],
  [
    ShieldCheck,
    'Stop a changed account',
    'Arora Electricals lists a different account from the one on file. Approval is blocked. Call the supplier using the number on record.',
    'Bank mismatch',
    'Approval blocked',
  ],
  [
    FileDown,
    'Prepare the payment run',
    'Choose a payment date and confirm each amount. Download a CSV of approved payments and a ZIP with the evidence and decision history.',
    'Ready to export',
    'No money moves',
  ],
] as const
const checks = [
  [
    'Line amounts',
    'Multiply each quantity by the unit rate and compare it with the printed line amount.',
  ],
  ['GST split', 'Recalculate each tax amount from the item values and check the split.'],
  ['Invoice total', 'Add the items, taxes and rounding. Even a ₹1 difference blocks approval.'],
  ['Open quantity', 'Compare billed quantities with what remains on the purchase order.'],
  ['Unit price', 'Flag rates above the order price and the agreed tolerance.'],
  ['Duplicate invoice', 'Compare supplier GSTIN, invoice number and total with earlier invoices.'],
  ['Goods receipt', 'Hold items until there is a receipt for the order line.'],
  ['Supplier bank details', 'Block a change to the supplier name, account number or IFSC.'],
]
const faq = [
  [
    'Can Vouch move money?',
    'No. You choose what to approve and download a payment file. Your bank handles any transfers.',
  ],
  [
    'Can I try it without an account?',
    'Yes. Try the sample run with fictional suppliers, or download the sample ZIP and import it in the demo desk.',
  ],
  [
    'What files can I use?',
    'A configured private desk accepts PDF, JPG and PNG invoices plus orders.csv, suppliers.csv and debits.csv. Upload them together or as a ZIP. The demo accepts the supplied samples only.',
  ],
  [
    'What does AI decide?',
    'A connected model reads invoice fields. Code checks the arithmetic and matching records. You authorise each payment. The built-in demo reads the text in its PDFs directly.',
  ],
  [
    'What happens to a blocked invoice?',
    'It stays out of the payment file. Check the evidence, ask the supplier for a correction and start a new run with the corrected records.',
  ],
]
function Tour({ close }: { close: () => void }) {
  const [step, set] = useState(0)
  const [playing, play] = useState(true)
  useEffect(() => {
    if (!playing) return
    const timer = setTimeout(() => {
      if (step === 3) play(false)
      else set(step + 1)
    }, 7200)
    return () => clearTimeout(timer)
  }, [playing, step])
  const [Icon, title, description, primary, secondary] = tour[step]
  return (
    <>
      <div className="tourArt">
        <div key={step}>
          <Icon size={30} />
          <b>{primary}</b>
          <span>{secondary}</span>
        </div>
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      <div className="row tourControls">
        <button
          className="icon"
          aria-label={playing ? 'Pause' : 'Play'}
          onClick={() => {
            if (step === 3 && !playing) set(0)
            play(!playing)
          }}
        >
          {playing ? <Pause /> : <Play />}
        </button>
        {tour.map((t, i) => (
          <button
            key={t[1]}
            className={'dot ' + (i === step ? 'on' : '')}
            aria-label={'Step ' + (i + 1)}
            onClick={() => {
              set(i)
              play(false)
            }}
          />
        ))}
        {step < 3 ? (
          <button className="primary" onClick={() => set(step + 1)}>
            Next <ArrowRight />
          </button>
        ) : (
          <a href="#demo" onClick={close} className="primary">
            Try sample run <ArrowRight />
          </a>
        )}
      </div>
    </>
  )
}
export default function Home() {
  const [panel, open] = useState('')
  const nav = ['How it works', 'Verification', 'FAQ']
  const close = () => open('')
  return (
    <main className="home">
      <header>
        <Brand />
        <nav>
          {nav.map((n) => (
            <button key={n} onClick={() => open(n)}>
              {n}
            </button>
          ))}
        </nav>
        <a className="enter" href="#desk">
          Open desk <ArrowUpRight />
        </a>
        <button className="mobile icon" aria-label="Menu" onClick={() => open('Menu')}>
          <Menu />
        </button>
      </header>
      <div className="hero">
        <div className="eyebrow">Supplier invoice verification</div>
        <h1>
          A calmer way
          <br />
          to check <em>invoices.</em>
        </h1>
        <p>
          Vouch checks invoices against orders and receipts,
          <br className="desktop" /> so you only review what doesn’t add up.
        </p>
        <div className="row calls">
          <a href="#demo" className="primary">
            Try sample run <ArrowRight />
          </a>
          <button className="watch" onClick={() => open(nav[0])}>
            <span>
              <Play fill="currentColor" strokeWidth={0} />
            </span>
            Watch tour
          </button>
        </div>
      </div>
      <figure className="scene">
        <img
          src="/invoice-review.webp"
          alt="An accountant compares a supplier invoice with the order on her laptop beside the delivered parcels."
          fetchPriority="high"
        />
        <figcaption className="trail" aria-label="Example from invoice INV-2291">
          <svg viewBox="0 0 200 300" preserveAspectRatio="none" aria-hidden="true">
            <path
              d="M110 30 C235 63 185 135 100 150 S-3 247 106 280"
              fill="none"
              stroke="#ffe3c3"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray="5 8"
            />
          </svg>
          <div className="float order">
            <span>
              <ClipboardCheck />
            </span>
            <div>
              Purchase order<strong>40 ordered</strong>
            </div>
          </div>
          <div className="float billed">
            <span>
              <ReceiptText />
            </span>
            <div>
              Invoice<strong>44 billed</strong>
            </div>
          </div>
          <div className="float difference">
            <span>
              <CircleAlert />
            </span>
            <div>
              Needs review<strong>4 extra units</strong>
            </div>
          </div>
        </figcaption>
      </figure>
      {panel && (
        <Modal title={panel} close={close}>
          {panel === 'Menu' ? (
            <div className="links">
              {nav.map((n) => (
                <button key={n} onClick={() => open(n)}>
                  {n}
                  <ArrowRight />
                </button>
              ))}
            </div>
          ) : panel === nav[0] ? (
            <Tour close={close} />
          ) : (
            <>
              {panel === nav[1] && (
                <p>Eight invoice checks, plus a bank statement match to catch prior payments.</p>
              )}
              {(panel === nav[1] ? checks : faq).map(([q, a], i) => (
                <details key={q}>
                  <summary>
                    {panel === nav[1] && <small>0{i + 1}</small>}
                    {q}
                    <Plus size={17} />
                  </summary>
                  <p>{a}</p>
                </details>
              ))}
              <a href="#demo" className="primary after" onClick={close}>
                Try sample run <ArrowRight />
              </a>
            </>
          )}
        </Modal>
      )}
    </main>
  )
}
