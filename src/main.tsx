import { useLayoutEffect, useEffect, useState, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import Home from './Home'
import { Guide } from './Guide'
import { guides } from './guides'
import './base.css'
import './home.css'
const Reader = lazy(() => import('./Reader'))
const Account = lazy(() => import('./Account'))
const Desk = lazy(() => import('./Desk'))
function App() {
  const [route, set] = useState(location.hash)
  const page = guides.find((g) => route === '#' + g.slug)
  useEffect(() => {
    document.title =
      route === '#reader'
        ? 'Free bill reader · Vouch'
        : page
          ? page.title + ' · Vouch'
          : 'Vouch — Supplier invoice review'
    if (page) document.querySelector<HTMLElement>('.guideBody h1')?.focus({ preventScroll: true })
  }, [page, route])
  useLayoutEffect(() => {
    const section =
      route === '#features' || route === '#faq' ? document.getElementById(route.slice(1)) : null
    if (section) {
      section.scrollIntoView({ behavior: 'auto' })
      section.focus({ preventScroll: true })
    } else window.scrollTo({ top: 0, behavior: route === '#home' ? 'auto' : 'instant' })
  }, [route])
  useEffect(() => {
    const listen = () => set(location.hash)
    window.addEventListener('hashchange', listen)
    return () => window.removeEventListener('hashchange', listen)
  }, [])
  if (route === '#reader')
    return (
      <Suspense fallback={<p role="status">Opening reader…</p>}>
        <Reader />
      </Suspense>
    )
  if (route === '#signup' || route === '#signin')
    return (
      <Suspense fallback={<p role="status">Opening account…</p>}>
        <Account key={route} signup={route === '#signup'} />
      </Suspense>
    )
  if (page) return <Guide page={page} />
  if (route === '#demo' || route === '#desk')
    return (
      <Suspense fallback={<p role="status">Opening desk…</p>}>
        <Desk key={route} sample={route === '#demo'} />
      </Suspense>
    )
  return <Home />
}
createRoot(document.getElementById('root')!).render(<App />)
