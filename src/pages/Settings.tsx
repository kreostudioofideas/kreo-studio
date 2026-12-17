import { useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from '../components/ui'
import { logout, removeMember, saveMember, updateMember, updateUser, useDB, useMember, useUser } from '../lib/store'
import type { Member, User } from '../lib/types'
import { fmtBytes, fmtDate } from '../lib/util'

const SECTIONS = [
  ['marchio', 'Studio', 'Come vi vedono i clienti'],
  ['account', 'Account', 'Nome, aspetto, dati'],
  ['team', 'Team', 'Chi può entrare'],
] as const
type Section = (typeof SECTIONS)[number][0]

const SWATCHES = ['#111111', '#5a5a5a', '#0f766e', '#15803d', '#b45309', '#b91c1c', '#9d174d', '#1d4ed8']

/** WCAG contrast of white text on the colour. */
function contrastOnWhite(hex: string) {
  const c = hex.replace('#', '').match(/.{2}/g)?.map((x) => parseInt(x, 16) / 255) || [0, 0, 0]
  const [r, g, b] = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return 1.05 / (lum + 0.05)
}
const vatOk = (v: string) => /^(IT)?\d{11}$/i.test(v.replace(/\s/g, ''))

export default function Settings() {
  const user = useUser()!
  const [params, setParams] = useSearchParams()
  const me = useMember()!
  const sections = SECTIONS.filter(([k]) => k !== 'team' || me.role === 'admin')
  const tab = (sections.find(([k]) => k === params.get('tab'))?.[0] || 'marchio') as Section
  const set = (patch: Partial<User>) => updateUser(user.id, patch)

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Impostazioni</h1>
          <p className="muted small">Le modifiche si salvano da sole.</p>
        </div>
      </div>
      <div className="settings">
        <nav className="settings-nav" aria-label="Sezioni">
          {sections.map(([k, label, sub]) => (
            <button key={k} className={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined} onClick={() => setParams({ tab: k })}>
              <b>{label}</b>
              <span>{sub}</span>
            </button>
          ))}
        </nav>
        <div className="settings-body">
          {tab === 'marchio' && <Brand user={user} set={set} />}
          {tab === 'account' && <Account user={user} set={set} me={me} />}
          {tab === 'team' && <Team me={me} />}
        </div>
      </div>
    </>
  )
}

function Brand({ user, set }: { user: User; set: (p: Partial<User>) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const contrast = contrastOnWhite(user.color)
  const vatBad = !!user.vat && !vatOk(user.vat)

  const readLogo = (f?: File) => {
    if (!f) return
    if (!f.type.startsWith('image/')) return toast('Il logo deve essere un’immagine: PNG, JPG o SVG')
    if (f.size > 500_000) return toast(`Il logo pesa ${fmtBytes(f.size)}: il massimo è 500 KB`)
    const r = new FileReader()
    r.onload = () => set({ logo: String(r.result) })
    r.readAsDataURL(f)
  }

  return (
    <div className="brand-grid">
      <div className="card col">
        <label className="field">
          Nome dello studio
          <input className="input" value={user.brandName} onChange={(e) => set({ brandName: e.target.value })} placeholder="Es. Studio Rossi" />
          <span className="hint">Compare in cima ai preventivi e nelle email ai clienti.</span>
        </label>

        <div className="field">
          <span>Logo</span>
          <div
            className={`logo-drop ${over ? 'over' : ''}`}
            onDragOver={(e) => (e.preventDefault(), setOver(true))}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault()
              setOver(false)
              readLogo(e.dataTransfer.files[0])
            }}
          >
            {user.logo ? <img src={user.logo} alt="Logo attuale" /> : <span className="muted small">Nessun logo: usiamo il nome dello studio</span>}
            <div className="row">
              <button type="button" className="btn btn-sm" onClick={() => input.current?.click()}>
                {user.logo ? 'Cambia' : 'Carica il logo'}
              </button>
              {user.logo && (
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => set({ logo: undefined })}>
                  Rimuovi
                </button>
              )}
            </div>
          </div>
          <span className="hint">PNG o SVG con sfondo trasparente, fino a 500 KB. Puoi anche trascinarlo qui.</span>
          <input ref={input} type="file" accept="image/*" hidden onChange={(e) => readLogo(e.target.files?.[0])} />
        </div>

        <div className="field">
          <span>Colore</span>
          <div className="swatches" role="radiogroup" aria-label="Colore del marchio">
            {SWATCHES.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={user.color === c} aria-label={c} className={`swatch ${user.color === c ? 'on' : ''}`} style={{ background: c }} onClick={() => set({ color: c })} />
            ))}
            <label className={`swatch custom ${SWATCHES.includes(user.color) ? '' : 'on'}`} title="Scegli un altro colore" style={SWATCHES.includes(user.color) ? undefined : { background: user.color }}>
              <input type="color" value={user.color} onChange={(e) => set({ color: e.target.value })} aria-label="Colore personalizzato" />
              {SWATCHES.includes(user.color) && <span aria-hidden="true">+</span>}
            </label>
          </div>
          {contrast < 4.5 ? (
            <span className="hint warn-text">Colore chiaro: il testo bianco sui pulsanti si legge male. Scegline uno più scuro.</span>
          ) : (
            <span className="hint">Si usa per pulsanti, intestazioni e firme nelle pagine dei clienti.</span>
          )}
        </div>

        <label className="field">
          Email per i clienti
          <input className="input" type="email" value={user.email} onChange={(e) => set({ email: e.target.value.trim() })} placeholder="info@kreostudio.it" />
          <span className="hint">Compare sui preventivi e riceve le domande dei clienti.</span>
        </label>

        <label className="field">
          Partita IVA
          <input className={`input ${vatBad ? 'invalid' : ''}`} value={user.vat || ''} onChange={(e) => set({ vat: e.target.value.toUpperCase() })} placeholder="IT01234567890" aria-invalid={vatBad} />
          <span className={`hint ${vatBad ? 'warn-text' : ''}`}>{vatBad ? 'Una partita IVA italiana ha 11 cifre, con o senza IT davanti.' : 'Compare sui preventivi.'}</span>
        </label>
      </div>

      <aside className="brand-preview" aria-label="Anteprima">
        <div className="muted small">Anteprima di come ti vede il cliente</div>
        <div className="bp-window">
          <div className="bp-url">kreostudio.it/d/…</div>
          <div className="bp-sheet">
            <div className="bp-head">
              <span className="bp-brand" style={{ color: user.color }}>
                {user.logo ? <img src={user.logo} alt="" /> : user.brandName || 'Il tuo studio'}
              </span>
              <span className="muted small">Preventivo</span>
            </div>
            <div className="bp-title">Nuovo sito web</div>
            <div className="bp-line" />
            <div className="bp-line short" />
            <div className="bp-opt">
              <span className="bp-letter" style={{ background: user.color }}>
                A
              </span>
              <span className="grow">Vetrina</span>
              <span className="bp-pick" style={{ borderColor: user.color, color: user.color }}>
                Scegli questa
              </span>
            </div>
            <div className="bp-foot">
              <span className="small muted">{user.vat && vatOk(user.vat) ? `P.IVA ${user.vat.replace(/^IT/i, 'IT ')}` : ''}</span>
              <span className="bp-btn" style={{ background: user.color }}>
                Firma
              </span>
            </div>
          </div>
        </div>
      </aside>
    </div>
  )
}

function Account({ user, set, me }: { user: User; set: (p: Partial<User>) => void; me: Member }) {
  const d = useDB()
  const nav = useNavigate()
  const exportData = () => {
    const data = {
      account: { ...user, logo: user.logo ? '(immagine)' : undefined },
      documenti: d.docs.filter((x) => x.ownerId === user.id).map(({ undo, ...rest }) => rest),
      consegne: d.deliveries.filter((x) => x.ownerId === user.id),
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `kreo-studio-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <div className="col" style={{ maxWidth: 620 }}>
      <div className="card col">
        <label className="field">
          Il tuo nome
          <input className="input" value={me.name || ''} onChange={(e) => updateMember(me.email, { name: e.target.value })} placeholder="Nome e cognome" />
          <span className="hint">Lo usiamo per salutarti.</span>
        </label>
        <label className="field">
          La tua email di accesso
          <input className="input" value={me.email} disabled />
          <span className="hint">{me.role === 'admin' ? 'Sei amministratore: gestisci il team nella sezione Team.' : 'Per cambiarla chiedi a un amministratore.'}</span>
        </label>
        <div className="field">
          <span>Aspetto dell’app</span>
          <div className="seg big" role="radiogroup" aria-label="Aspetto dell’app">
            {(
              [
                ['auto', 'Come il sistema'],
                ['light', 'Chiaro'],
                ['dark', 'Scuro'],
              ] as const
            ).map(([k, l]) => (
              <button key={k} role="radio" aria-checked={user.theme === k} className={user.theme === k ? 'on' : ''} onClick={() => set({ theme: k })}>
                {l}
              </button>
            ))}
          </div>
          <span className="hint">I documenti restano sempre su foglio bianco, anche in modalità scura.</span>
        </div>
      </div>

      <div className="card col">
        <div className="row between wrap">
          <div>
            <h3 style={{ margin: 0 }}>Scarica i tuoi dati</h3>
            <p className="muted small" style={{ margin: '2px 0 0' }}>
              Preventivi, firme e consegne in un file. I file caricati nelle consegne restano scaricabili da ogni consegna.
            </p>
          </div>
          <button className="btn btn-sm" onClick={exportData}>
            Scarica
          </button>
        </div>
      </div>

      <div className="card col danger-zone">
        <div className="row between wrap">
          <div>
            <h3 style={{ margin: 0 }}>Esci</h3>
            <p className="muted small" style={{ margin: '2px 0 0' }}>
              Account creato il {fmtDate(user.createdAt)}.
            </p>
          </div>
          <button
            className="btn btn-sm"
            onClick={() => {
              logout()
              nav('/')
            }}
          >
            Esci
          </button>
        </div>
      </div>
    </div>
  )
}

function Team({ me }: { me: Member }) {
  const d = useDB()
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Member['role']>('member')
  const [err, setErr] = useState('')
  const admins = d.members.filter((m) => m.role === 'admin').length
  const add = (e: React.FormEvent) => {
    e.preventDefault()
    const v = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return setErr('Controlla l’email: manca qualcosa, ad esempio la chiocciola o il dominio.')
    if (d.members.some((m) => m.email.toLowerCase() === v)) return setErr('Questa persona è già nel team.')
    saveMember(v, role)
    toast(`${v} può entrare in Kreo Studio`)
    setEmail('')
    setErr('')
  }
  return (
    <div className="col" style={{ maxWidth: 620 }}>
      <div className="card" style={{ padding: 0 }}>
        {d.members.map((m) => {
          const self = m.email === me.email
          const lastAdmin = m.role === 'admin' && admins === 1
          return (
            <div key={m.email} className="list-row team-row">
              <div className="grow" style={{ minWidth: 0 }}>
                <b className="ellipsis" style={{ display: 'block' }}>
                  {m.name || m.email}
                  {self && <span className="muted"> (tu)</span>}
                </b>
                {m.name && <span className="muted small">{m.email}</span>}
              </div>
              <select
                className="input sort"
                value={m.role}
                disabled={lastAdmin}
                title={lastAdmin ? 'Serve almeno un amministratore' : undefined}
                aria-label={`Ruolo di ${m.email}`}
                onChange={(e) => updateMember(m.email, { role: e.target.value as Member['role'] })}
              >
                <option value="admin">Amministratore</option>
                <option value="member">Collaboratore</option>
              </select>
              <button
                className="btn btn-sm btn-ghost"
                disabled={self || lastAdmin}
                title={self ? 'Non puoi toglierti da solo' : lastAdmin ? 'Serve almeno un amministratore' : undefined}
                onClick={() => {
                  if (!confirm(`Togliere ${m.email} dal team? Non potrà più entrare.`)) return
                  removeMember(m.email)
                  toast(`${m.email} non può più entrare`)
                }}
              >
                Togli
              </button>
            </div>
          )
        })}
      </div>

      <form className="card col" onSubmit={add} noValidate>
        <h3 style={{ margin: 0 }}>Aggiungi una persona</h3>
        <div className="team-add">
          <input className="input" type="email" value={email} onChange={(e) => (setEmail(e.target.value), setErr(''))} placeholder="nome@kreostudio.it" aria-label="Email" aria-invalid={!!err} />
          <select className="input sort" value={role} onChange={(e) => setRole(e.target.value as Member['role'])} aria-label="Ruolo">
            <option value="member">Collaboratore</option>
            <option value="admin">Amministratore</option>
          </select>
          <button className="btn btn-primary">Aggiungi</button>
        </div>
        {err && <p className="form-error">{err}</p>}
        <span className="hint">Tutti vedono e modificano preventivi e consegne. Gli amministratori gestiscono anche il team.</span>
      </form>
    </div>
  )
}
