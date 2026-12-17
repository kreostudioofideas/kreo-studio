import { useState } from 'react'
import { mailtoLink, whatsappLink } from '../lib/util'
import { copy, Modal } from './ui'

interface Props {
  title: string
  link: string
  email: string
  phone: string
  subject: string
  defaultMessage: string
  onSent: () => void
  onClose: () => void
}

export default function SendDialog({ title, link, email: e0, phone: p0, subject, defaultMessage, onSent, onClose }: Props) {
  const [email, setEmail] = useState(e0)
  const [phone, setPhone] = useState(p0)
  const [msg, setMsg] = useState(defaultMessage)
  const full = `${msg}\n\n${link}`
  return (
    <Modal onClose={onClose}>
      <h2>{title}</h2>
      <div className="col">
        <label className="field">
          Messaggio
          <textarea className="input" rows={4} value={msg} onChange={(e) => setMsg(e.target.value)} />
        </label>
        <div className="sim-mail" style={{ wordBreak: 'break-all' }}>
          {link}
        </div>
        <div className="row">
          <label className="field grow">
            Email cliente
            <input className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="cliente@email.it" />
          </label>
          <a
            className="btn btn-primary"
            style={{ alignSelf: 'flex-end' }}
            href={mailtoLink(email, subject, full)}
            onClick={onSent}
          >
            Apri email
          </a>
        </div>
        <div className="row">
          <label className="field grow">
            WhatsApp
            <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+39 333 1234567" />
          </label>
          <a
            className="btn"
            style={{ alignSelf: 'flex-end', background: '#25d366', color: '#fff', borderColor: '#25d366' }}
            href={whatsappLink(phone, full)}
            target="_blank"
            rel="noreferrer"
            onClick={onSent}
          >
            Apri WhatsApp
          </a>
        </div>
        <div className="row between">
          <button
            className="btn"
            onClick={() => {
              copy(link)
              onSent()
            }}
          >
            Copia il link
          </button>
          <button className="btn btn-ghost" onClick={onClose}>
            Chiudi
          </button>
        </div>
        <p className="muted small">
          Nel prototipo l’email si apre nel tuo programma di posta. Con il backend partirà dalla piattaforma con il tuo marchio.
        </p>
      </div>
    </Modal>
  )
}
