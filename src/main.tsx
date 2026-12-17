import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import AppLayout from './components/AppLayout'
import { ToastHost } from './components/ui'
import { useUser } from './lib/store'
import Auth from './pages/Auth'
import DeliveriesList, { DeliveryEditor, NewDelivery } from './pages/Deliveries'
import DocEditor from './pages/DocEditor'
import Documents, { Templates } from './pages/Documents'
import Home from './pages/Home'
import PublicDelivery from './pages/PublicDelivery'
import PublicDoc, { Certificate } from './pages/PublicDoc'
import Settings from './pages/Settings'
import './styles.css'

function NotFound() {
  const user = useUser()
  return (
    <div className="empty" style={{ paddingTop: 120 }}>
      <h2>Questa pagina non esiste</h2>
      <p>Forse l’indirizzo è scritto male, o la pagina è stata spostata.</p>
      {user && (
        <Link className="btn btn-primary" to="/app">
          Torna alla home
        </Link>
      )}
    </div>
  )
}

function Theme() {
  const user = useUser()
  useEffect(() => {
    const pref = user?.theme || 'auto'
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => (document.documentElement.dataset.theme = pref === 'auto' ? (mq.matches ? 'dark' : 'light') : pref)
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [user?.theme])
  return null
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Theme />
      <Routes>
        <Route path="/" element={<Auth />} />
        <Route path="/accedi" element={<Auth />} />
        <Route path="/d/:id" element={<PublicDoc />} />
        <Route path="/d/:id/attestato" element={<Certificate />} />
        <Route path="/c/:id" element={<PublicDelivery />} />
        <Route path="/app" element={<AppLayout />}>
          <Route index element={<Home />} />
          <Route path="documenti" element={<Documents />} />
          <Route path="modelli" element={<Templates />} />
          <Route path="doc/:id" element={<DocEditor />} />
          <Route path="consegne" element={<DeliveriesList />} />
          <Route path="consegne/nuova" element={<NewDelivery />} />
          <Route path="consegne/:id" element={<DeliveryEditor />} />
          <Route path="impostazioni" element={<Settings />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
      <ToastHost />
    </BrowserRouter>
  </StrictMode>,
)
