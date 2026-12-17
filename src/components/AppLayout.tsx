import { useState, type ReactNode } from 'react'
import { NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom'
import { logout, update, useDB, useMember, useUser } from '../lib/store'
import { ago } from '../lib/util'
import { Logo } from './ui'

const Icon = ({ children }: { children: ReactNode }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
)
const icons = {
  home: (
    <Icon>
      <path d="M3 11 12 4l9 7M5 10v10h5v-6h4v6h5V10" />
    </Icon>
  ),
  docs: (
    <Icon>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </Icon>
  ),
  box: (
    <Icon>
      <path d="M21 8 12 3 3 8v8l9 5 9-5z" />
      <path d="m3 8 9 5 9-5M12 13v8" />
    </Icon>
  ),
  plus: (
    <Icon>
      <path d="M12 5v14M5 12h14" />
    </Icon>
  ),
  cog: (
    <Icon>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </Icon>
  ),
  bell: (
    <Icon>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0" />
    </Icon>
  ),
}

export default function AppLayout() {
  const user = useUser()
  const d = useDB()
  const nav = useNavigate()
  const member = useMember()
  const [bell, setBell] = useState(false)
  if (!user) return <Navigate to="/" replace />

  const notes = d.notifications.filter((n) => n.userId === user.id)
  const unread = notes.filter((n) => !n.read).length

  return (
    <div className="shell">
      <aside className="side no-print">
        <div style={{ padding: '2px 10px 22px' }}>
          <Logo to="/app" />
        </div>
        <NavLink to="/app" end className="nav">
          {icons.home} Home
        </NavLink>
        <NavLink to="/app/documenti" className="nav">
          {icons.docs} Documenti
        </NavLink>
        <NavLink to="/app/consegne" className="nav">
          {icons.box} Consegne
        </NavLink>
        <NavLink to="/app/modelli" className="nav">
          {icons.plus} Nuovo preventivo
        </NavLink>
        <NavLink to="/app/impostazioni" className="nav">
          {icons.cog} Impostazioni
        </NavLink>
        <div className="grow" />
        <div className="side-foot col" style={{ gap: 8 }}>
          <span className="muted small" style={{ padding: '0 12px' }}>{member?.email}</span>
          <button
            className="btn btn-ghost btn-sm"
            style={{ justifyContent: 'flex-start', color: 'var(--muted)' }}
            onClick={() => {
              logout()
              nav('/')
            }}
          >
            Esci
          </button>
        </div>
      </aside>
      <main className="main">
        <div className="row no-print" style={{ justifyContent: 'flex-end', marginBottom: 4, position: 'relative' }}>
          <button
            className="btn btn-ghost bell"
            aria-label={`Notifiche${unread ? `, ${unread} da leggere` : ''}`}
            onClick={() => {
              setBell(!bell)
              if (!bell) update((db) => db.notifications.forEach((n) => n.userId === user.id && (n.read = true)))
            }}
          >
            {icons.bell}
            {unread > 0 && <span className="dot">{unread}</span>}
          </button>
          {bell && (
            <div className="card" style={{ position: 'absolute', top: 44, right: 0, width: 360, zIndex: 20, padding: 0, maxHeight: 420, overflow: 'auto', boxShadow: 'var(--paper-shadow)' }}>
              <div style={{ padding: '14px 18px 6px', fontWeight: 600 }}>Notifiche</div>
              {notes.length === 0 && <div className="empty small">Qui vedrai aperture, firme e note dei clienti.</div>}
              {notes.slice(0, 30).map((n) => (
                <a
                  key={n.id}
                  className="list-row"
                  style={{ padding: '12px 18px', cursor: 'pointer', display: 'block' }}
                  onClick={() => {
                    setBell(false)
                    nav(n.link)
                  }}
                >
                  <div className="small">{n.text}</div>
                  <div className="muted small">{ago(n.at)}</div>
                </a>
              ))}
            </div>
          )}
        </div>
        <Outlet />
      </main>
    </div>
  )
}
