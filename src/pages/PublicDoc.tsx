import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import DocView from '../components/DocView'
import { contentOf, docStatus, getDB, notify, now, optionTotal, update, updateDoc, useDB } from '../lib/store'
import type { Doc, User } from '../lib/types'
import { deviceInfo, eur, fmtDate, fmtDateTime, sha256 } from '../lib/util'

const daysLeft = (iso?: string) => (iso ? Math.ceil((new Date(iso).getTime() - Date.now()) / 864e5) : undefined)

export default function PublicDoc() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const preview = params.has('anteprima')
  const d = useDB()
  const doc = d.docs.find((x) => x.id === id)
  const owner = d.users.find((u) => u.id === doc?.ownerId)
  const tracked = useRef(false)
  const [optionId, setOptionId] = useState<string>()
  const [signing, setSigning] = useState(false)

  useEffect(() => {
    if (!doc || preview || tracked.current || doc.status === 'signed') return
    tracked.current = true
    const info = deviceInfo()
    updateDoc(doc.id, (x) => x.opens.push({ at: now(), ...info }))
    notify(doc.ownerId, `${doc.clientName || 'Il cliente'} ha aperto «${doc.title}»`, `/app/doc/${doc.id}`)
  }, [doc?.id])

  useEffect(() => {
    if (doc && !optionId && doc.options.length === 1) setOptionId(doc.options[0].id)
  }, [doc?.id])

  if (!doc || !owner)
    return (
      <div className="client-page">
        <div className="empty" style={{ paddingTop: 120 }}>
          <h2>Questo documento non è più disponibile</h2>
          <p>Il link potrebbe essere stato ritirato. Chiedi a chi te l’ha mandato di inviartene uno nuovo.</p>
        </div>
      </div>
    )

  const st = docStatus(doc)
  const open = st === 'sent' || st === 'draft'
  const option = doc.options.find((o) => o.id === optionId)
  const gross = (o = option) => (o ? optionTotal(o) * (1 + doc.vatRate / 100) : 0)
  const left = daysLeft(doc.expiresAt)
  const needsChoice = doc.options.length > 1 && !option

  const startSigning = () => {
    if (needsChoice) {
      document.querySelector('.doc .opt')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }
    setSigning(true)
  }

  return (
    <div className="client-page">
      {preview && <div className="preview-strip no-print">Anteprima: stai vedendo il documento come il cliente. Le aperture non vengono registrate.</div>}

      <header className="client-top no-print">
        <div className="client-top-in">
          <span className="client-brand" style={{ color: owner.color }}>
            {owner.logo ? <img src={owner.logo} alt={owner.brandName} /> : owner.brandName}
          </span>
          <span className="client-status">
            {st === 'signed' && <span className="badge ok">Firmato il {fmtDate(doc.signature!.signedAt)}</span>}
            {st === 'expired' && <span className="badge danger">Offerta scaduta</span>}
            {open && left !== undefined && (
              <span className={`badge ${left <= 3 ? 'warn' : ''}`}>{left <= 0 ? 'Scade oggi' : left === 1 ? 'Valida fino a domani' : `Valida ancora ${left} giorni`}</span>
            )}
          </span>
          <span className="client-actions">
            <a className="btn btn-sm btn-ghost" href={`mailto:${owner.email}?subject=${encodeURIComponent('Domanda su: ' + doc.title)}`}>
              Fai una domanda
            </a>
            <button className="btn btn-sm" onClick={() => window.print()}>
              Salva PDF
            </button>
          </span>
        </div>
      </header>

      <main className="client-main">
        {st === 'signed' && doc.signature && (
          <div className="client-notice ok no-print">
            <div>
              <b>Hai firmato questo documento.</b> Tu e {owner.brandName} avete ricevuto una copia via email.
            </div>
            <Link className="btn btn-sm" to={`/d/${doc.id}/attestato`}>
              Attestato di firma
            </Link>
          </div>
        )}
        {st === 'expired' && (
          <div className="client-notice warn no-print">
            <div>
              <b>Questa offerta è scaduta il {fmtDate(doc.expiresAt)}.</b> Non si può più firmare: scrivi a {owner.brandName} per riceverne una aggiornata.
            </div>
            <a className="btn btn-sm" href={`mailto:${owner.email}?subject=${encodeURIComponent('Offerta scaduta: ' + doc.title)}`}>
              Scrivi a {owner.brandName}
            </a>
          </div>
        )}

        <DocView
          content={doc}
          owner={owner}
          selected={doc.signature?.optionId ?? optionId}
          onSelect={open ? setOptionId : undefined}
          signer={doc.signature ? { name: doc.signature.name, caption: `Firmato il ${fmtDateTime(doc.signature.signedAt)} con codice inviato a ${doc.signature.email}` } : undefined}
        />
        <p className="client-legal no-print">
          Firma elettronica semplice ai sensi dell’art. 25 del Regolamento eIDAS. Per firmare ti serve solo l’accesso alla tua email: ti mandiamo un codice di 6 cifre.
        </p>
      </main>

      {open && (
        <div className="sign-bar no-print">
          <div className="sign-bar-in">
            <div className="sign-bar-text">
              {option ? (
                <>
                  <span className="muted small">{doc.options.length > 1 ? `Opzione ${option.label}, ${option.title}` : option.title || 'Totale'}</span>
                  <b>
                    {eur(gross())}
                    <span className="muted small"> {doc.vatRate > 0 ? 'IVA inclusa' : ''}</span>
                  </b>
                </>
              ) : doc.options.length > 1 ? (
                <>
                  <span className="muted small">{doc.options.length} opzioni</span>
                  <b>Scegline una per firmare</b>
                </>
              ) : (
                <b>Leggi il documento e firmalo</b>
              )}
            </div>
            <button className="btn btn-primary btn-lg" onClick={startSigning}>
              {needsChoice ? 'Scegli un’opzione' : 'Firma'}
            </button>
          </div>
        </div>
      )}

      {signing && <SignSheet doc={doc} owner={owner} optionId={optionId} gross={gross()} onClose={() => setSigning(false)} />}
    </div>
  )
}

type Step = 'review' | 'who' | 'code' | 'done'

function SignSheet({ doc, owner, optionId, gross, onClose }: { doc: Doc; owner: User; optionId?: string; gross: number; onClose: () => void }) {
  const option = doc.options.find((o) => o.id === optionId)
  const licenses = doc.licenses.filter(Boolean)
  const [step, setStep] = useState<Step>('review')
  const [license, setLicense] = useState(licenses.length === 1 ? licenses[0] : '')
  const [note, setNote] = useState('')
  const [name, setName] = useState(() => localStorage.getItem('firmalo:signer-name') || '')
  const [email, setEmail] = useState(() => localStorage.getItem('firmalo:signer-email') || doc.clientEmail || '')
  const [code, setCode] = useState('')
  const [simCode, setSimCode] = useState<string>()
  const [cooldown, setCooldown] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const k = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && step !== 'done' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [step])

  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown(cooldown - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  const sendCode = () => {
    const c = String(Math.floor(100000 + Math.random() * 900000))
    update((db) => (db.otps[doc.id] = { code: c, email, exp: Date.now() + 10 * 60e3 }))
    setSimCode(c)
    setCode('')
    setCooldown(30)
  }

  const toWho = () => {
    setError('')
    if (licenses.length > 0 && !license) return setError('Scegli come userai il lavoro: serve per la licenza d’uso.')
    setStep('who')
  }

  const toCode = () => {
    setError('')
    if (name.trim().length < 3) return setError('Scrivi nome e cognome come vuoi che compaiano nella firma.')
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Controlla l’email: deve essere un indirizzo a cui puoi accedere ora.')
    localStorage.setItem('firmalo:signer-name', name.trim())
    localStorage.setItem('firmalo:signer-email', email.trim())
    sendCode()
    setStep('code')
  }

  const sign = async (value = code) => {
    setError('')
    const otp = getDB().otps[doc.id]
    if (!otp || otp.exp < Date.now()) return setError('Il codice è scaduto. Chiedine uno nuovo.')
    if (otp.code !== value || otp.email !== email.trim()) return setError('Il codice non corrisponde. Controlla l’ultima email ricevuta.')
    setBusy(true)
    const signedAt = now()
    const hash = await sha256(JSON.stringify({ content: contentOf(doc), optionId, license, note, email: email.trim(), signedAt }))
    const info = deviceInfo()
    update((db) => {
      const x = db.docs.find((y) => y.id === doc.id)!
      x.status = 'signed'
      x.signature = { name: name.trim(), email: email.trim(), optionId, license, note, signedAt, hash, device: `${info.device} · ${info.browser}` }
      delete db.otps[doc.id]
    })
    notify(doc.ownerId, `${name.trim()} ha firmato «${doc.title}»${option ? ` (opzione ${option.label})` : ''}`, `/app/doc/${doc.id}`)
    setBusy(false)
    setStep('done')
  }

  const steps: Step[] = ['review', 'who', 'code']
  const idx = steps.indexOf(step)

  return (
    <div className="sheet-back" onMouseDown={(e) => e.target === e.currentTarget && step !== 'done' && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        {step !== 'done' && (
          <div className="sheet-head">
            <ol className="sheet-steps" aria-label="Passaggi della firma">
              {['Riepilogo', 'Chi firma', 'Codice'].map((l, i) => (
                <li key={l} className={i < idx ? 'done' : i === idx ? 'on' : ''}>
                  {l}
                </li>
              ))}
            </ol>
            <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Chiudi">
              Chiudi
            </button>
          </div>
        )}

        {step === 'review' && (
          <div className="col">
            <h2 id="sheet-title">Stai per accettare</h2>
            <div className="recap">
              <div>
                <div className="muted small">{doc.title}</div>
                <b>{option ? `${doc.options.length > 1 ? `Opzione ${option.label}: ` : ''}${option.title}` : 'Il documento così com’è'}</b>
              </div>
              {option && (
                <div className="recap-total">
                  {eur(gross)}
                  <span className="muted small">{doc.vatRate > 0 ? `IVA ${doc.vatRate}% inclusa` : 'IVA non applicata'}</span>
                </div>
              )}
            </div>
            {licenses.length > 0 && (
              <fieldset className="choice">
                <legend>Come userai il lavoro?</legend>
                {licenses.map((l) => (
                  <label key={l} className={`choice-row ${license === l ? 'on' : ''}`}>
                    <input type="radio" name="license" checked={license === l} onChange={() => setLicense(l)} />
                    {l}
                  </label>
                ))}
              </fieldset>
            )}
            <label className="field">
              Vuoi aggiungere una nota per {owner.brandName}? (facoltativa)
              <textarea className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Es. preferiamo iniziare a febbraio" />
            </label>
            {error && <p className="form-error">{error}</p>}
            <button className="btn btn-primary btn-lg" onClick={toWho}>
              Continua
            </button>
          </div>
        )}

        {step === 'who' && (
          <form
            className="col"
            onSubmit={(e) => {
              e.preventDefault()
              toCode()
            }}
          >
            <h2 id="sheet-title">Chi firma?</h2>
            <p className="muted" style={{ margin: 0 }}>
              Ti mandiamo un codice di 6 cifre per confermare che l’email è tua.
            </p>
            <label className="field">
              Nome e cognome
              <input className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            </label>
            <label className="field">
              Email
              <input className="input" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            {error && <p className="form-error">{error}</p>}
            <div className="row">
              <button type="button" className="btn btn-lg" onClick={() => setStep('review')}>
                Indietro
              </button>
              <button className="btn btn-primary btn-lg grow">Mandami il codice</button>
            </div>
          </form>
        )}

        {step === 'code' && (
          <div className="col">
            <h2 id="sheet-title">Inserisci il codice</h2>
            <p className="muted" style={{ margin: 0 }}>
              L’abbiamo mandato a <b style={{ color: 'var(--text)' }}>{email}</b>.{' '}
              <button type="button" className="link-btn" onClick={() => setStep('who')}>
                Cambia email
              </button>
            </p>
            {simCode && (
              <div className="sim-mail">
                Email simulata nel prototipo. Il codice è <b>{simCode}</b>
              </div>
            )}
            <OtpInput
              key={simCode}
              onChange={(v) => {
                setCode(v)
                setError('')
                if (/^\d{6}$/.test(v)) sign(v)
              }}
            />
            {error && <p className="form-error">{error}</p>}
            <button className="btn btn-primary btn-lg" disabled={code.length !== 6 || busy} onClick={() => sign()}>
              {busy ? 'Firma in corso…' : 'Firma il documento'}
            </button>
            <div className="row between small">
              <button type="button" className="link-btn" disabled={cooldown > 0} onClick={sendCode}>
                {cooldown > 0 ? `Nuovo codice tra ${cooldown} s` : 'Mandami un nuovo codice'}
              </button>
              <span className="muted">Il codice vale 10 minuti</span>
            </div>
          </div>
        )}

        {step === 'done' && (
          <div className="col done-state">
            <h2 id="sheet-title">Firmato</h2>
            <div className="done-sign">
              <span>{name.trim()}</span>
            </div>
            <p style={{ margin: 0 }}>
              Grazie. {owner.brandName} ha ricevuto la tua firma{option ? ` per l’opzione ${option.label}` : ''} e una copia è in arrivo a {email}.
            </p>
            <div className="row wrap">
              <Link className="btn btn-primary" to={`/d/${doc.id}/attestato`}>
                Scarica l’attestato
              </Link>
              <button className="btn" onClick={onClose}>
                Torna al documento
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export function OtpInput({ onChange }: { onChange: (v: string) => void }) {
  const refs = useRef<(HTMLInputElement | null)[]>([])
  const [digits, setDigits] = useState<string[]>(() => Array(6).fill(''))
  const first = useRef(true)
  useEffect(() => refs.current[0]?.focus(), [])
  useEffect(() => {
    if (first.current) return void (first.current = false)
    onChange(digits.join(''))
  }, [digits])
  const setAt = (i: number, ch: string) =>
    setDigits((d) => {
      const n = [...d]
      n[i] = ch
      return n
    })
  const onPaste = (e: ClipboardEvent) => {
    const got = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
    if (!got) return
    e.preventDefault()
    setDigits(Array.from({ length: 6 }, (_, i) => got[i] || ''))
    refs.current[Math.min(got.length, 5)]?.focus()
  }
  const onKey = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !e.currentTarget.value && i > 0) {
      e.preventDefault()
      setAt(i - 1, '')
      refs.current[i - 1]?.focus()
    }
    if (e.key === 'ArrowLeft' && i > 0) refs.current[i - 1]?.focus()
    if (e.key === 'ArrowRight' && i < 5) refs.current[i + 1]?.focus()
  }
  return (
    <div className="otp" onPaste={onPaste} role="group" aria-label="Codice di 6 cifre">
      {digits.map((dg, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el
          }}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={6}
          aria-label={`Cifra ${i + 1}`}
          value={dg}
          onChange={(e) => {
            const got = e.target.value.replace(/\D/g, '')
            // A whole code can land in one box (autofill from email/SMS, fast typing): spread it.
            if (got.length > 1) {
              const fresh = got.startsWith(dg) && dg ? got.slice(dg.length) : got
              setDigits((d) => {
                const n = [...d]
                for (let k = 0; k < fresh.length && i + k < 6; k++) n[i + k] = fresh[k]
                return n
              })
              refs.current[Math.min(i + fresh.length, 5)]?.focus()
              return
            }
            setAt(i, got)
            if (got && i < 5) refs.current[i + 1]?.focus()
          }}
          onKeyDown={(e) => onKey(i, e)}
          onFocus={(e) => e.target.select()}
        />
      ))}
    </div>
  )
}

export function Certificate() {
  const { id } = useParams()
  const d = useDB()
  const doc = d.docs.find((x) => x.id === id)
  const owner = d.users.find((u) => u.id === doc?.ownerId)
  if (!doc?.signature || !owner) return <div className="empty">Attestato non disponibile: il documento non è firmato.</div>
  const s = doc.signature
  const opt = doc.options.find((o) => o.id === s.optionId)
  const rows: [string, string][] = [
    ['Documento', doc.title],
    ['Emesso da', `${owner.brandName} (${owner.email})`],
    ['Firmatario', s.name],
    ['Email verificata', `${s.email} (codice OTP a 6 cifre)`],
    ['Data e ora', fmtDateTime(s.signedAt)],
    ['Opzione scelta', opt ? `${opt.label} – ${opt.title}` : '—'],
    ['Licenza d’uso', s.license || '—'],
    ['Nota del firmatario', s.note || '—'],
    ['Dispositivo', s.device],
    ['Aperture prima della firma', String(doc.opens.length)],
    ['Impronta SHA-256', s.hash],
  ]
  return (
    <div style={{ maxWidth: 760, margin: '0 auto', padding: 32 }}>
      <div className="row between no-print" style={{ marginBottom: 16 }}>
        <Link to={`/d/${doc.id}`} className="btn btn-sm">
          Torna al documento
        </Link>
        <button className="btn btn-primary btn-sm" onClick={() => window.print()}>
          Scarica PDF
        </button>
      </div>
      <div className="doc" style={{ padding: 48 }}>
        <div className="muted small">Attestato di firma elettronica</div>
        <h1>{doc.title}</h1>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.92rem', marginTop: 16 }}>
          <tbody>
            {rows.map(([k, v]) => (
              <tr key={k}>
                <td className="muted" style={{ padding: '10px 8px', width: 220, verticalAlign: 'top' }}>{k}</td>
                <td style={{ padding: '10px 8px', wordBreak: 'break-all' }}>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted small" style={{ marginTop: 20 }}>
          Firma elettronica semplice ai sensi dell’art. 25 del Regolamento (UE) 910/2014 (eIDAS). L’impronta SHA-256 è calcolata sul contenuto del
          documento e sulle scelte del firmatario al momento della firma: qualsiasi modifica successiva produce un’impronta diversa.
        </p>
      </div>
    </div>
  )
}
