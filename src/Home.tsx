import { useState, useEffect } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  ClipboardCheck,
  ReceiptText,
  CircleAlert,
  Play,
  Menu,
  Pause,
  Files,
  Calculator,
  ShieldCheck,
  FileDown,
} from 'lucide-react'
import { Brand, Modal } from './common'

import { Features, Questions } from './LandingDetails'
import { Footer } from './Guide'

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
function Tour({ close }: { close: () => void }) {
  const [step, set] = useState(0)
  const [playing, play] = useState(
    () => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  )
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
      <div className="tourArt" role="img" aria-label={title}>
        {tour.map(([, label], i) => (
          <div
            key={label}
            className={step === i ? 'shown' : ''}
            style={{ backgroundPosition: (i % 2 ? '100%' : '0%') + ' ' + (i > 1 ? '100%' : '0%') }}
          />
        ))}
      </div>
      <div className="tourStat" aria-live="polite">
        <Icon size={18} />
        <b>{primary}</b>
        <span>{secondary}</span>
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
            aria-pressed={i === step}
            className={'dot ' + (i === step ? 'on' : '')}
            aria-label={'Step ' + (i + 1)}
            onClick={() => {
              set(i)
              play(false)
            }}
          />
        ))}
        {step < 3 ? (
          <button
            className="primary"
            onClick={() => {
              play(false)
              set(step + 1)
            }}
          >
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
  const close = () => open('')
  const links = (
    <>
      <a href="#reader" onClick={close}>
        Read a bill
      </a>
      <a href="#features" onClick={close}>
        Features
      </a>
      <button onClick={() => open('How it works')}>How it works</button>
      <a href="#faq" onClick={close}>
        FAQ
      </a>
      <a href="#start" onClick={close}>
        Guides
      </a>
    </>
  )
  return (
    <>
      <main>
        <div className="home">
          <header>
            <Brand />
            <nav aria-label="Main">
              {links}
              <a href="#desk">
                Open desk <ArrowUpRight size={15} />
              </a>
            </nav>
            <div className="accountLinks">
              <a href="#signin">Sign in</a>
              <a className="signupLink" href="#signup">
                Sign up
              </a>
            </div>
            <button className="mobile icon" aria-label="Menu" onClick={() => open('Menu')}>
              <Menu />
            </button>
          </header>
          <div className="hero">
            <div className="eyebrow">For shopkeepers and small businesses</div>
            <h1>
              Check your bills <br />
              before you <em>pay.</em>
            </h1>
            <p>
              Vouch checks bills against your orders
              <br className="desktop" /> for extra items and higher prices.
            </p>
            <div className="row calls">
              <a href="#demo" className="primary">
                Try sample run <ArrowRight />
              </a>
              <button className="watch" onClick={() => open('How it works')}>
                <span>
                  <Play fill="currentColor" strokeWidth={0} />
                </span>
                Watch tour
              </button>
            </div>
          </div>
          <figure className="scene">
            <img
              src="/shopkeeper.webp"
              alt="A fruit seller checks a supplier’s invoice against her order book with a calculator at her stall."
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
                <nav className="links" aria-label="Mobile">
                  {links}
                  <a href="#desk">Open desk</a>
                </nav>
              ) : (
                <Tour close={close} />
              )}
            </Modal>
          )}
        </div>
        <Features />
        <Questions />
      </main>
      <Footer />
    </>
  )
}
