import { useEffect, useState, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import Home from './Home'
import './base.css'
import './home.css'
const Desk = lazy(() => import('./Desk'))
function App() {
  const [route, set] = useState(location.hash)
  useEffect(() => {
    const listen = () => {
      set(location.hash)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', listen)
    return () => window.removeEventListener('hashchange', listen)
  }, [])
  if (route === '#demo' || route === '#desk')
    return (
      <Suspense fallback={<p role="status">Opening desk…</p>}>
        <Desk sample={route === '#demo'} />
      </Suspense>
    )
  return <Home />
}
createRoot(document.getElementById('root')!).render(<App />)
