import { ArrowRight, ArrowUp, ArrowUpRight, ChevronRight, Download, FileDown } from 'lucide-react'
import { Brand } from './common'
import { guides } from './guides'
import './guide.css'

type Page = (typeof guides)[number]
const demoLink = (
  <a href="#demo" className="primary">
    Try sample run <ArrowRight />
  </a>
)
const samples = (
  <a className="sampleLink" href="/sample.zip" download>
    <Download size={15} /> Sample ZIP
  </a>
)

function GuideLink({ guide, current }: { guide: Page; current?: Page }) {
  return (
    <a href={'#' + guide.slug} aria-current={current === guide ? 'page' : undefined}>
      {guide.title}
    </a>
  )
}
export function Footer({ current }: { current?: Page }) {
  return (
    <footer className="siteFooter">
      <div className="footerGrid">
        <div className="footIntro">
          <Brand />
          <p>Check supplier invoices and prepare a payment run your team can trace.</p>
        </div>
        <nav aria-label="Product">
          <h2>Product</h2>
          <a href="#desk">
            Open desk <ArrowUpRight size={14} />
          </a>
          <a href="#reader">Free bill reader</a>
          <a href="#demo">Try sample run</a>
          <a href="#features">Features</a>
          <GuideLink guide={guides[2]} current={current} />
        </nav>
        <nav aria-label="Guides">
          <h2>Guides</h2>
          {[guides[0], guides[3], guides[4]].map((guide) => (
            <GuideLink key={guide.slug} guide={guide} current={current} />
          ))}
        </nav>
        <nav aria-label="Resources">
          <h2>Resources</h2>
          <GuideLink guide={guides[1]} current={current} />
          {samples}
          <a href="#faq">FAQ</a>
          <GuideLink guide={guides[5]} current={current} />
        </nav>
      </div>
      <div className="footBase">
        <span>© {new Date().getFullYear()} Vouch</span>
        <button
          onClick={() => {
            window.scrollTo(0, 0)
            document.querySelector<HTMLElement>('header .brand')?.focus({ preventScroll: true })
          }}
        >
          Back to top <ArrowUp size={15} />
        </button>
      </div>
    </footer>
  )
}
export function Guide({ page }: { page: Page }) {
  const next = guides[guides.indexOf(page) + 1]
  return (
    <>
      <header className="guideTop">
        <Brand />
        <a className="enter" href="#desk">
          Open desk <ArrowUpRight />
        </a>
      </header>
      <main className="guideMain">
        <nav className="guideNav" aria-label="All guides">
          <h2 className="eyebrow">Vouch guides</h2>
          {guides.map((guide) => (
            <GuideLink key={guide.slug} guide={guide} current={page} />
          ))}
          <div>{samples}</div>
        </nav>
        <article className="guideBody">
          <div className="crumb">
            <a href="#home">Home</a>
            <ChevronRight size={14} /> Guides
          </div>
          <h1 tabIndex={-1}>{page.title}</h1>
          <p className="intro">{page.intro}</p>
          {page.slug === 'start' && demoLink}
          {page.slug === 'files' && (
            <div className="guideEnd">
              <a className="primary" href="/sample.zip" download>
                <Download /> Download sample ZIP
              </a>
              <a className="secondary" href="/spreadsheets.zip" download>
                <Download />
                CSV examples for accounts
              </a>
            </div>
          )}
          {page.slug === 'start' && (
            <img
              className="guidePainting"
              src="/invoice-review.webp"
              alt="The supplier invoice and delivered parcels on the reviewer’s desk"
            />
          )}
          <div className="instructions">
            {page.sections.map(([title, text, columns], i) => (
              <section key={title}>
                <span aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                <div>
                  <h2>{title}</h2>
                  <p>{text}</p>
                  {columns && (
                    <div className="fields">
                      <code>{columns}</code>
                      {page.slug === 'files' && (
                        <a
                          download={title}
                          href={'data:text/csv;charset=utf-8,' + encodeURIComponent(columns + '\r\n')}
                        >
                          <FileDown size={17} /> Download {title} template
                        </a>
                      )}
                    </div>
                  )}
                </div>
              </section>
            ))}
          </div>
          <div className="guideEnd">
            {page.slug !== 'start' && demoLink}
            {next ? (
              <a href={'#' + next.slug}>
                {next.title} <ArrowRight size={17} />
              </a>
            ) : (
              <a href="#home">
                Return home <ArrowRight size={17} />
              </a>
            )}
          </div>
        </article>
      </main>
      <Footer current={page} />
    </>
  )
}
