import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { DeliveryStatus, DocStatus } from '../lib/types'

export function Logo({ to = '/app' }: { to?: string }) {
  return (
    <Link to={to} className="logo" aria-label="Kreo Studio, pagina iniziale">
      <img src="/brand/kreo-logo.svg" alt="Kreo Studio" />
    </Link>
  )
}

export function Modal({ children, onClose, wide }: { children: ReactNode; onClose: () => void; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={wide ? { maxWidth: 760 } : undefined}>
        {children}
      </div>
    </div>
  )
}

let toastSetter: ((s: string | null) => void) | null = null
export function toast(msg: string) {
  toastSetter?.(msg)
}
export function ToastHost() {
  const [msg, setMsg] = useState<string | null>(null)
  toastSetter = setMsg
  useEffect(() => {
    if (!msg) return
    const t = setTimeout(() => setMsg(null), 2600)
    return () => clearTimeout(t)
  }, [msg])
  return msg ? <div className="toast">{msg}</div> : null
}

const DOC_STATUS: Record<DocStatus, [string, string]> = {
  draft: ['Bozza', ''],
  sent: ['Inviato', 'accent'],
  signed: ['Firmato', 'ok'],
  expired: ['Scaduto', 'danger'],
}
export const DocBadge = ({ status }: { status: DocStatus }) => (
  <span className={`badge ${DOC_STATUS[status][1]}`}>{DOC_STATUS[status][0]}</span>
)

const DEL_STATUS: Record<DeliveryStatus, [string, string]> = {
  draft: ['Bozza', ''],
  sent: ['Inviata', 'accent'],
  approved: ['Approvata', 'ok'],
  changes: ['Modifiche richieste', 'warn'],
}
export const DeliveryBadge = ({ status }: { status: DeliveryStatus }) => (
  <span className={`badge ${DEL_STATUS[status][1]}`}>{DEL_STATUS[status][0]}</span>
)

export async function copy(text: string) {
  await navigator.clipboard.writeText(text)
  toast('Link copiato')
}
