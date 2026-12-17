import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import DocView from '../components/DocView'
import PaperEditor from '../components/PaperEditor'
import SendDialog from '../components/SendDialog'
import { DocBadge, copy } from '../components/ui'
import { CategoryPicker } from '../components/Categories'
import { applyChat, type Change } from '../lib/ai'
import { contentOf, createDoc, docStatus, now, optionTotal, update, updateDoc, useDB, useUser } from '../lib/store'
import { KIND_LABEL, STYLES } from '../lib/templates'
import type { Doc, DocKind } from '../lib/types'
import { addDays, ago, appUrl, eur, fmtDateTime } from '../lib/util'

const SWATCHES = ['#111111', '#5a5a5a', '#0f766e', '#15803d', '#b45309', '#b91c1c', '#9d174d', '#1d4ed8']

export default function DocEditor() {
  const { id } = useParams()
  const d = useDB()
  const user = useUser()!
  const nav = useNavigate()
  const doc = d.docs.find((x) => x.id === id && x.ownerId === user.id)
  const [tab, setTab] = useState<'doc' | 'activity'>('doc')
  const [sending, setSending] = useState(false)
  if (!doc) return <div className="empty">Questo documento non esiste più. Torna a Documenti per vedere gli altri.</div>

  const st = docStatus(doc)
  const locked = doc.status === 'signed'
  const link = appUrl(`/d/${doc.id}`)
  const set = (fn: (x: Doc) => void, snapshot = false) => updateDoc(doc.id, fn, { snapshot })
  const signer = doc.signature
    ? { name: doc.signature.name, caption: `Firmato il ${fmtDateTime(doc.signature.signedAt)} con codice inviato a ${doc.signature.email}` }
    : undefined
  const duplicate = () => {
    const c = createDoc(user.id, { ...contentOf(doc), title: `${doc.title} (copia)` })
    nav(`/app/doc/${c.id}`)
  }
  const undo = () =>
    update((db) => {
      const x = db.docs.find((y) => y.id === doc.id)!
      const [prev, ...rest] = x.undo
      Object.assign(x, prev, { undo: rest, updatedAt: now() })
    })

  return (
    <>
      <div className="editor-bar">
        <div className="row">
          <Link to="/app/documenti" className="btn btn-ghost btn-sm">
            ‹ Documenti
          </Link>
          <DocBadge status={st} />
          {!locked && <span className="muted small">Salvato {ago(doc.updatedAt)}</span>}
        </div>
        <div className="row wrap">
          {!locked && (
            <button className="btn btn-sm btn-ghost" disabled={doc.undo.length === 0} onClick={undo} title="Annulla l’ultima modifica">
              Annulla
            </button>
          )}
          <a className="btn btn-sm" href={`/d/${doc.id}?anteprima=1`} target="_blank" rel="noreferrer">
            Vedi come cliente
          </a>
          {locked ? (
            <>
              <Link className="btn btn-sm" to={`/d/${doc.id}/attestato`} target="_blank">
                Attestato di firma
              </Link>
              <button className="btn btn-primary btn-sm" onClick={() => nav(`/app/consegne/nuova?doc=${doc.id}`)}>
                Consegna i file
              </button>
            </>
          ) : (
            <button className="btn btn-primary btn-sm" onClick={() => setSending(true)}>
              {doc.status === 'draft' ? 'Invia al cliente' : 'Invia di nuovo'}
            </button>
          )}
        </div>
      </div>

      <div className="tabs">
        <button className={`tab ${tab === 'doc' ? 'active' : ''}`} onClick={() => setTab('doc')}>
          Documento
        </button>
        <button className={`tab ${tab === 'activity' ? 'active' : ''}`} onClick={() => setTab('activity')}>
          Attività{doc.opens.length > 0 ? ` (${doc.opens.length} aperture)` : ''}
        </button>
      </div>

      {tab === 'activity' && <Activity doc={doc} />}
      {tab === 'doc' &&
        (locked ? (
          <div className="col">
            <div className="card row between wrap">
              <span>
                Firmato da <b>{doc.signature!.name}</b> il {fmtDateTime(doc.signature!.signedAt)}. Un documento firmato non si modifica: duplicalo per farne una nuova versione.
              </span>
              <button className="btn btn-sm" onClick={duplicate}>
                Duplica
              </button>
            </div>
            <DocView content={doc} owner={user} signedLabel="Firmato" signer={signer} />
          </div>
        ) : (
          <div className="editor-grid">
            <div>
              {st === 'sent' && doc.opens.length > 0 && (
                <div className="editor-note">Il cliente ha già aperto questo documento. Le modifiche gli appaiono al prossimo caricamento della pagina.</div>
              )}
              <PaperEditor doc={doc} owner={user} set={set} />
              <p className="muted small" style={{ marginTop: 12 }}>
                Scrivi direttamente sul foglio. Invio in una voce passa alla quantità, poi al prezzo, poi a una nuova voce.
              </p>
            </div>
            <aside className="editor-side">
              <SidePanel doc={doc} set={set} />
              {doc.kind === 'preventivo' && (
                <div className="side-block">
                  <CategoryPicker value={doc.categories || []} onChange={(v) => set((x) => (x.categories = v))} />
                  <span className="muted small">Solo per voi, il cliente non le vede.</span>
                </div>
              )}
              <AiChat doc={doc} />
              <StylePicker doc={doc} set={set} />
              <div className="side-block row">
                <button className="btn btn-sm" onClick={duplicate}>
                  Duplica
                </button>
                <button
                  className="btn btn-sm btn-ghost btn-danger"
                  onClick={() => {
                    if (!confirm(`Eliminare «${doc.title}»? Il link del cliente smetterà di funzionare.`)) return
                    update((db) => (db.docs = db.docs.filter((x) => x.id !== doc.id)))
                    nav('/app/documenti')
                  }}
                >
                  Elimina
                </button>
              </div>
            </aside>
          </div>
        ))}

      {sending && (
        <SendDialog
          title="Invia il documento"
          link={link}
          email={doc.clientEmail}
          phone={doc.clientPhone}
          subject={doc.title}
          defaultMessage={`Ciao${doc.clientName ? ' ' + doc.clientName : ''}, ecco il documento «${doc.title}». Puoi vederlo e firmarlo online da qui:`}
          onSent={() =>
            set((x) => {
              if (x.status === 'draft') {
                x.status = 'sent'
                x.sentAt = now()
              }
            })
          }
          onClose={() => setSending(false)}
        />
      )}
    </>
  )
}

function SidePanel({ doc, set }: { doc: Doc; set: (fn: (x: Doc) => void, snapshot?: boolean) => void }) {
  const totals = doc.options.map(optionTotal)
  return (
    <>
      <div className="side-block col">
        <h3>Destinatario</h3>
        <label className="field">
          Email
          <input className="input" type="email" value={doc.clientEmail} placeholder="cliente@email.it" onChange={(e) => set((x) => (x.clientEmail = e.target.value))} />
        </label>
        <label className="field">
          Telefono per WhatsApp
          <input className="input" type="tel" value={doc.clientPhone} placeholder="+39 333 1234567" onChange={(e) => set((x) => (x.clientPhone = e.target.value))} />
        </label>
      </div>
      <div className="side-block col">
        <h3>Offerta</h3>
        <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <label className="field">
            Tipo
            <select className="input" value={doc.kind} onChange={(e) => set((x) => (x.kind = e.target.value as DocKind))}>
              {Object.entries(KIND_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            IVA
            <select className="input" value={doc.vatRate} onChange={(e) => set((x) => (x.vatRate = Number(e.target.value)), true)}>
              {[22, 10, 5, 4, 0].map((v) => (
                <option key={v} value={v}>
                  {v === 0 ? 'Esente (0%)' : `${v}%`}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="field">
          Valida fino al
          <input
            className="input"
            type="date"
            value={doc.expiresAt?.slice(0, 10) || ''}
            onChange={(e) => set((x) => (x.expiresAt = e.target.value ? new Date(e.target.value + 'T23:59:59').toISOString() : undefined))}
          />
        </label>
        <div className="chips">
          {[7, 15, 30].map((n) => (
            <button key={n} className="chip" onClick={() => set((x) => (x.expiresAt = addDays(n).slice(0, 10) + 'T23:59:59.000Z'), true)}>
              {n} giorni
            </button>
          ))}
          {doc.expiresAt && (
            <button className="chip" onClick={() => set((x) => (x.expiresAt = undefined), true)}>
              Nessuna scadenza
            </button>
          )}
        </div>
        {totals.length > 0 && (
          <div className="totals">
            {doc.options.map((o, i) => (
              <div key={o.id} className="row between small">
                <span>
                  {o.label} {o.title || 'Senza nome'}
                </span>
                <b>{eur(totals[i] * (1 + doc.vatRate / 100))}</b>
              </div>
            ))}
            <div className="muted small">{doc.vatRate > 0 ? 'Totali IVA inclusa' : 'Totali senza IVA'}</div>
          </div>
        )}
      </div>
    </>
  )
}

function StylePicker({ doc, set }: { doc: Doc; set: (fn: (x: Doc) => void, snapshot?: boolean) => void }) {
  const user = useUser()!
  return (
    <div className="side-block col">
      <h3>Aspetto</h3>
      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 6 }}>
        {STYLES.map((s) => (
          <button
            type="button"
            key={s.id}
            aria-pressed={doc.style === s.id}
            className={`style-card ${doc.style === s.id ? 'on' : ''}`}
            onClick={() => set((x) => (x.style = s.id), true)}
          >
            {s.name}
          </button>
        ))}
      </div>
      <div className="row wrap" style={{ gap: 8 }}>
        {SWATCHES.map((c) => (
          <button
            type="button"
            key={c}
            aria-label={`Colore ${c}`}
            className={`swatch ${user.color === c ? 'on' : ''}`}
            style={{ background: c }}
            onClick={() => update((db) => (db.users.find((u) => u.id === user.id)!.color = c))}
          />
        ))}
      </div>
      <span className="muted small">
        Il colore vale per tutti i tuoi documenti. Il logo si cambia in <Link to="/app/impostazioni">Impostazioni</Link>.
      </span>
    </div>
  )
}

interface Msg {
  me: boolean
  text: string
  changes?: Change[]
}

function AiChat({ doc }: { doc: Doc }) {
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [input, setInput] = useState('')

  const send = () => {
    if (!input.trim()) return
    const res = applyChat(contentOf(doc), input)
    if (res.changes.length) {
      updateDoc(doc.id, (x) => Object.assign(x, res.content), { snapshot: true })
    }
    setMsgs((m) => [...m, { me: true, text: input }, { me: false, text: res.reply, changes: res.changes }])
    setInput('')
  }

  return (
    <div className="side-block col">
      <h3 style={{ margin: 0 }}>Modifica a parole</h3>
      {msgs.length === 0 && (
        <>
          <span className="muted small">Scrivi cosa cambiare. Vedrai ogni voce prima e dopo, e potrai annullare.</span>
          <div className="chips">
            {['abbassa opzione B del 10%', 'sconto 5%', 'scade tra 15 giorni', 'iva 0'].map((q) => (
              <button key={q} type="button" className="chip" onClick={() => setInput(q)}>
                {q}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="chat">
        {msgs.map((m, i) => (
          <div key={i} className={`bubble ${m.me ? 'me' : 'ai'}`}>
            {m.text}
            {m.changes && m.changes.length > 0 && (
              <div style={{ marginTop: 6 }}>
                {m.changes.map((c, j) => (
                  <div key={j} className="small">
                    <b>{c.where}</b>: <span className="diff-before">{c.before}</span> → <span className="diff-after">{c.after}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
      >
        <input className="input" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Scrivi una modifica…" />
        <button className="btn btn-primary btn-sm">Invia</button>
      </form>
    </div>
  )
}

function Activity({ doc }: { doc: Doc }) {
  return (
    <div className="col">
      <div className="stats three">
        <div>
          <div className="muted small">Inviato</div>
          <div style={{ marginTop: 6 }}>{doc.sentAt ? fmtDateTime(doc.sentAt) : 'Non ancora'}</div>
        </div>
        <div>
          <div className="muted small">Aperture</div>
          <div className="stat">{doc.opens.length}</div>
        </div>
        <div>
          <div className="muted small">Firma</div>
          <div style={{ marginTop: 6 }}>{doc.signature ? fmtDateTime(doc.signature.signedAt) : 'Non ancora firmato'}</div>
        </div>
      </div>
      {doc.signature && (
        <div className="card">
          <h3>Firma</h3>
          <p className="small">
            <b>{doc.signature.name}</b> ({doc.signature.email}) ha scelto{' '}
            <b>{doc.options.find((o) => o.id === doc.signature!.optionId)?.title || '—'}</b>
            {doc.signature.license && (
              <>
                , licenza <b>{doc.signature.license}</b>
              </>
            )}
            .
          </p>
          {doc.signature.note && <p className="small">Nota: «{doc.signature.note}»</p>}
          <p className="muted small" style={{ wordBreak: 'break-all' }}>
            SHA-256: {doc.signature.hash}
          </p>
        </div>
      )}
      <div className="card" style={{ padding: 0 }}>
        <div style={{ padding: 16 }}>
          <h3 style={{ margin: 0 }}>Aperture</h3>
        </div>
        {[...doc.opens].reverse().map((o, i) => (
          <div key={i} className="list-row small">
            <span className="grow">{fmtDateTime(o.at)}</span>
            <span className="muted">
              {o.device}, {o.browser}, {o.place}
            </span>
          </div>
        ))}
        {doc.opens.length === 0 && <div className="empty small">Il cliente non l’ha ancora aperto.</div>}
      </div>
      <button className="btn btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => copy(appUrl(`/d/${doc.id}`))}>
        Copia link cliente
      </button>
    </div>
  )
}

