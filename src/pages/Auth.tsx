import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Logo } from '../components/ui'
import { findMember, logIn, useUser } from '../lib/store'
import { OtpInput } from './PublicDoc'

type Step = 'email' | 'code'

/**
 * Kreo's private door, and the platform's home page: email, then a code.
 * Only people on the team (Impostazioni > Team) get a code.
 */
export default function Auth() {
  const user = useUser()
  const nav = useNavigate()
  const [step, setStep] = useState<Step>('email')
  const [email, setEmail] = useState(() => localStorage.getItem('firmalo:last-email') || '')
  const [code, setCode] = useState('')
  const [err, setErr] = useState('')
  const [wait, setWait] = useState(0)
  const [tries, setTries] = useState(0)

  useEffect(() => {
    if (wait <= 0) return
    const t = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])

  if (user) return <Navigate to="/app" replace />

  const send = () => {
    const e = email.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return setErr('Controlla l’email: manca qualcosa, ad esempio la chiocciola o il dominio.')
    if (!findMember(e)) return setErr('Questa email non fa parte del team di Kreo Studio. Chiedi a un amministratore di aggiungerti.')
    setErr('')
    setCode(String(Math.floor(100000 + Math.random() * 900000)))
    setWait(30)
    setStep('code')
  }
  const check = (v: string) => {
    if (v.length < 6) return v && setErr('')
    if (v !== code) {
      setTries((n) => n + 1)
      return setErr('Il codice non è giusto: riprova. Vale solo l’ultimo che ti abbiamo mandato.')
    }
    localStorage.setItem('firmalo:last-email', email.trim())
    logIn(email.trim())
    nav('/app')
  }

  return (
    <div className="auth">
      <div className="auth-form">
        <Logo />
        <div className="auth-body">
          {step === 'email' && (
            <form
              className="col"
              noValidate
              onSubmit={(e) => {
                e.preventDefault()
                send()
              }}
            >
              <h1>Entra in Kreo Studio</h1>
              <p className="muted" style={{ margin: 0 }}>
                Preventivi e consegne dello studio. Ti mandiamo un codice via email.
              </p>
              <label className="field">
                La tua email di lavoro
                <input
                  className="input input-lg"
                  type="email"
                  autoComplete="email"
                  autoFocus
                  value={email}
                  onChange={(e) => (setEmail(e.target.value), setErr(''))}
                  placeholder="nome@kreostudio.it"
                  aria-invalid={!!err}
                />
              </label>
              {err && <p className="form-error">{err}</p>}
              <button className="btn btn-primary btn-lg">Continua</button>
            </form>
          )}

          {step === 'code' && (
            <div className="col">
              <h1>Controlla la posta</h1>
              <p className="muted" style={{ margin: 0 }}>
                Abbiamo mandato un codice di 6 cifre a <b style={{ color: 'var(--text)' }}>{email.trim()}</b>.{' '}
                <button className="link-btn" onClick={() => (setStep('email'), setErr(''))}>
                  Cambia
                </button>
              </p>
              <div className="sim-mail">
                Email simulata nel prototipo. Il codice è <b>{code}</b>
              </div>
              <OtpInput key={`${code}-${tries}`} onChange={check} />
              {err && <p className="form-error">{err}</p>}
              <div className="row between small">
                <span className="muted">Il codice vale 10 minuti.</span>
                <button className="link-btn" disabled={wait > 0} onClick={send}>
                  {wait > 0 ? `Nuovo codice tra ${wait} s` : 'Mandami un nuovo codice'}
                </button>
              </div>
              <p className="muted small" style={{ margin: 0 }}>Non trovi l’email? Guarda nello spam o nella cartella Promozioni.</p>
            </div>
          )}

        </div>
      </div>
      <aside className="auth-side" aria-hidden="true">
        <img className="auth-mark" src="/brand/kreo-logo.svg" alt="" />
      </aside>
    </div>
  )
}
