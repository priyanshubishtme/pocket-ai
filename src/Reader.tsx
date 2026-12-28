import { Brand } from './common'
import BillUpload from './BillUpload'
import './desk.css'

export default function Reader() {
  return (
    <main className="desk reader">
      <header className="deskTop">
        <div className="wrap between">
          <Brand />
          <a className="link" href="#desk">
            Open desk ↗
          </a>
        </div>
      </header>
      <section className="welcome surface">
        <div className="banner" />
        <div className="welcomeBody">
          <div className="eyebrow">Free bill reader</div>
          <h1>Read a bill</h1>
          <BillUpload connected={false} busy={false} />
          <a className="link row after" download href="/example-bill.pdf">
            Download an example PDF
          </a>
        </div>
      </section>
    </main>
  )
}
