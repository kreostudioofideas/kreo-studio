import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import SendDialog from '../components/SendDialog'
import { DeliveryBadge, copy } from '../components/ui'
import { deleteFile, fileUrl, putFile } from '../lib/files'
import { LINK_DAYS, now, uid, update, useDB, useUser } from '../lib/store'
import type { DFile, DNote, Delivery, User } from '../lib/types'
import { addDays, ago, appUrl, fileKind, fmtBytes, fmtDate, fmtDateTime, fmtTime } from '../lib/util'

const isActive = (x: Delivery) => new Date(x.expiresAt) > new Date()

export function deliveryUsage(deliveries: Delivery[], user: User) {
  const mine = deliveries.filter((x) => x.ownerId === user.id)
  const ids = new Set<string>()
  let bytes = 0
  for (const dl of mine) for (const v of dl.versions) for (const f of v.files) if (!ids.has(f.id)) (ids.add(f.id), (bytes += f.size))
  return { active: mine.filter(isActive).length, bytes }
}

type DFilter = 'all' | 'review' | 'changes' | 'approved' | 'expired'
const DFILTERS: Record<DFilter, string> = { all: 'Tutte', review: 'Dal cliente', changes: 'Da rivedere', approved: 'Approvate', expired: 'Scadute' }
const dState = (x: Delivery): Exclude<DFilter, 'all'> | 'draft' =>
  !isActive(x) ? 'expired' : x.status === 'approved' ? 'approved' : x.status === 'changes' ? 'changes' : x.status === 'sent' ? 'review' : 'draft'

export default function DeliveriesList() {
  const user = useUser()!
  const d = useDB()
  const nav = useNavigate()
  const [filter, setFilter] = useState<DFilter>('all')
  const [q, setQ] = useState('')
  const mine = d.deliveries.filter((x) => x.ownerId === user.id)
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const list = mine
    .filter((x) => filter === 'all' || dState(x) === filter)
    .filter((x) => words.every((w) => `${x.title} ${x.clientName}`.toLowerCase().includes(w)))
  const count = (f: DFilter) => (f === 'all' ? mine.length : mine.filter((x) => dState(x) === f).length)
  const u = deliveryUsage(d.deliveries, user)
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Consegne</h1>
          <p className="muted small">
            {u.active === 1 ? '1 consegna attiva' : `${u.active} consegne attive`}, {fmtBytes(u.bytes)} di file
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => nav('/app/consegne/nuova')}>
          + Nuova consegna
        </button>
      </div>
      {mine.length > 0 && (
        <div className="list-tools">
          <input className="input search" type="search" placeholder="Cerca per titolo o cliente" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cerca consegne" />
          <div className="chips" role="group" aria-label="Filtra per stato">
            {(Object.keys(DFILTERS) as DFilter[]).map((f) => (
              <button key={f} className={`chip ${filter === f ? 'on' : ''}`} onClick={() => setFilter(f)} aria-pressed={filter === f} disabled={f !== 'all' && count(f) === 0 && filter !== f}>
                {DFILTERS[f]} <span className="chip-n">{count(f)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="card" style={{ padding: 0 }}>
        {mine.length === 0 && (
          <div className="empty">
            <p>Carica video, foto o PDF e mandali al cliente con un link. Lui li guarda, lascia note e approva.</p>
            <button className="btn btn-primary" onClick={() => nav('/app/consegne/nuova')}>
              Crea la prima consegna
            </button>
          </div>
        )}
        {mine.length > 0 && list.length === 0 && (
          <div className="empty">
            <p>Nessuna consegna corrisponde.</p>
            <button className="btn" onClick={() => (setQ(''), setFilter('all'))}>
              Mostra tutte
            </button>
          </div>
        )}
        {list.map((x) => {
          const v = x.versions[x.versions.length - 1]
          const visits = x.events.filter((e) => e.type === 'visit')
          const open = x.notes.filter((n) => !n.done).length
          const st = dState(x)
          const label = {
            draft: v.publishedAt ? 'Da inviare' : 'Bozza',
            review: visits.length ? `Aperta ${visits.length === 1 ? 'una volta' : `${visits.length} volte`}` : 'Inviata, non aperta',
            changes: 'Modifiche richieste',
            approved: 'Approvata',
            expired: 'Link scaduto',
          }[st]
          const tone = { draft: 'draft', review: 'sent', changes: 'expired', approved: 'signed', expired: 'draft' }[st]
          return (
            <Link key={x.id} to={`/app/consegne/${x.id}`} className="list-row doc-row">
              <div className="doc-row-main">
                <div className="list-title ellipsis">{x.title}</div>
                <div className="muted small ellipsis">
                  {x.clientName || 'Cliente da indicare'}, versione {v.n}, {v.files.length} file
                </div>
              </div>
              <div className="doc-row-status">
                <span className={`status-text s-${tone}`}>{label}</span>
                <div className="muted small ellipsis">
                  {open > 0 && st !== 'approved' ? `${open} ${open === 1 ? 'nota aperta' : 'note aperte'}` : isActive(x) ? `fino al ${fmtDate(x.expiresAt)}` : `scaduto il ${fmtDate(x.expiresAt)}`}
                </div>
              </div>
              <div className="doc-row-value muted small" style={{ fontWeight: 500 }}>
                {fmtBytes(v.files.reduce((s, f) => s + f.size, 0))}
              </div>
            </Link>
          )
        })}
      </div>
    </>
  )
}

export function NewDelivery() {
  const user = useUser()!
  const d = useDB()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const done = useRef(false)
  useEffect(() => {
    if (done.current) return
    done.current = true
    const doc = d.docs.find((x) => x.id === params.get('doc'))
    const dl: Delivery = {
      id: uid(12),
      ownerId: user.id,
      docId: doc?.id,
      title: doc ? doc.title.replace(/^(Preventivo|Proposta)\s*:?\s*/i, '') || doc.title : 'Nuova consegna',
      clientName: doc?.clientName || '',
      clientEmail: doc?.signature?.email || doc?.clientEmail || '',
      clientPhone: doc?.clientPhone || '',
      message: 'Ecco i file del progetto. Puoi guardarli, lasciare note e approvare.',
      language: 'it',
      theme: 'light',
      expiresAt: addDays(LINK_DAYS),
      status: 'draft',
      versions: [{ n: 1, description: 'Prima consegna', files: [] }],
      notes: [],
      events: [],
      createdAt: now(),
    }
    update((db) => db.deliveries.unshift(dl))
    nav(`/app/consegne/${dl.id}`, { replace: true })
  }, [])
  return null
}

type Setter = (fn: (x: Delivery) => void) => void
const KIND = { video: 'Video', image: 'Foto', pdf: 'PDF', audio: 'Audio', other: 'File' }

function useThumb(f: DFile) {
  const kind = fileKind(f.type, f.name)
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (kind === 'image' || kind === 'video') fileUrl(f.id).then(setUrl)
  }, [f.id])
  return { kind, url }
}

export function DeliveryEditor() {
  const { id } = useParams()
  const user = useUser()!
  const d = useDB()
  const nav = useNavigate()
  const dl = d.deliveries.find((x) => x.id === id && x.ownerId === user.id)
  const [sending, setSending] = useState(false)
  if (!dl) return <div className="empty">Questa consegna non esiste più. Torna a Consegne per vedere le altre.</div>

  const set: Setter = (fn) => update((db) => fn(db.deliveries.find((y) => y.id === dl.id)!))
  const v = dl.versions[dl.versions.length - 1]
  const link = appUrl(`/c/${dl.id}`)
  const publish = (description: string) => {
    set((x) => {
      const cur = x.versions[x.versions.length - 1]
      cur.publishedAt = now()
      if (description.trim()) cur.description = description.trim()
      if (cur.n > 1) x.status = 'sent'
    })
    setSending(true)
  }

  return (
    <>
      <div className="editor-bar">
        <div className="row editor-title">
          <Link to="/app/consegne" className="btn btn-ghost btn-sm">
            ‹ Consegne
          </Link>
          <input className="title-input" value={dl.title} onChange={(e) => set((x) => (x.title = e.target.value))} aria-label="Titolo della consegna" />
          <DeliveryBadge status={dl.status} />
        </div>
        <div className="row">
          <a className="btn btn-sm" href={`${link}?anteprima=1`} target="_blank" rel="noreferrer">
            Vedi come cliente
          </a>
          {v.publishedAt && (
            <button className="btn btn-primary btn-sm" onClick={() => setSending(true)}>
              {dl.sentAt ? 'Invia di nuovo' : 'Invia al cliente'}
            </button>
          )}
        </div>
      </div>

      <div className="editor-grid">
        <div className="col" style={{ gap: 16 }}>
          <NextStep dl={dl} set={set} />
          <VersionPanel dl={dl} set={set} onPublish={publish} />
        </div>
        <aside className="editor-side">
          <ClientNotes dl={dl} set={set} />
          <Activity dl={dl} />
          <Access dl={dl} set={set} />
          <div className="side-block">
            <button
              className="btn btn-danger btn-sm"
              onClick={() => {
                if (!confirm(`Eliminare «${dl.title}» e tutti i suoi file? Il link smetterà di funzionare.`)) return
                dl.versions.forEach((ver) => ver.files.forEach((f) => deleteFile(f.id)))
                update((db) => (db.deliveries = db.deliveries.filter((x) => x.id !== dl.id)))
                nav('/app/consegne')
              }}
            >
              Elimina consegna
            </button>
          </div>
        </aside>
      </div>

      {sending && (
        <SendDialog
          title={v.n > 1 ? `Invia la versione ${v.n}` : 'Invia la consegna'}
          link={link}
          email={dl.clientEmail}
          phone={dl.clientPhone}
          subject={dl.title}
          defaultMessage={
            v.n > 1
              ? `Ciao${dl.clientName ? ' ' + dl.clientName : ''}, ecco la versione ${v.n} di «${dl.title}»${v.description ? `. ${v.description.replace(/\.$/, '')}` : ''}.`
              : `Ciao${dl.clientName ? ' ' + dl.clientName : ''}, i file di «${dl.title}» sono pronti. Puoi guardarli, lasciare note e approvare da qui.`
          }
          onSent={() =>
            set((x) => {
              if (x.status === 'draft') x.status = 'sent'
              x.sentAt = now()
            })
          }
          onClose={() => setSending(false)}
        />
      )}
    </>
  )
}

/* One banner that says where the delivery stands and what to do next. */
function NextStep({ dl, set }: { dl: Delivery; set: Setter }) {
  const v = dl.versions[dl.versions.length - 1]
  const decision = dl.events.filter((e) => e.type === 'approve' || e.type === 'changes').pop()
  const open = dl.notes.filter((n) => !n.done && n.version === v.n).length
  const visits = dl.events.filter((e) => e.type === 'visit' && (!v.publishedAt || e.at > v.publishedAt))
  const watched = Math.max(0, ...dl.events.filter((e) => e.type === 'progress' && v.publishedAt && e.at > v.publishedAt).map((e) => e.value || 0))
  const who = dl.clientName || 'Il cliente'
  const newVersion = () => set((x) => x.versions.push({ n: v.n + 1, description: '', files: structuredClone(v.files) }))

  if (!v.publishedAt) return null
  if (dl.status === 'changes' && decision)
    return (
      <div className="next-step warn">
        <div>
          <b>
            {who} ha chiesto modifiche {ago(decision.at)}
          </b>
          <div className="muted small">{open ? `${open} ${open === 1 ? 'nota aperta' : 'note aperte'} sulla versione ${v.n}. Le trovi qui a destra.` : 'Leggi le note qui a destra.'}</div>
        </div>
        <button className="btn btn-primary" onClick={newVersion}>
          Prepara la versione {v.n + 1}
        </button>
      </div>
    )
  if (dl.status === 'approved' && decision)
    return (
      <div className="next-step ok">
        <div>
          <b>
            {who} ha approvato la versione {v.n}
          </b>
          <div className="muted small">{fmtDateTime(decision.at)}. Il lavoro è chiuso: i file restano scaricabili fino al {fmtDate(dl.expiresAt)}.</div>
        </div>
      </div>
    )
  if (!dl.sentAt)
    return (
      <div className="next-step">
        <div>
          <b>Versione {v.n} pubblicata</b>
          <div className="muted small">Manca solo l’invio: il cliente non ha ancora il link.</div>
        </div>
      </div>
    )
  return (
    <div className="next-step">
      <div>
        <b>{visits.length ? `${who} l’ha aperta ${visits.length === 1 ? 'una volta' : `${visits.length} volte`}` : `In attesa che ${who === 'Il cliente' ? 'il cliente' : who} la apra`}</b>
        <div className="muted small">
          Inviata {ago(dl.sentAt)}
          {visits.length ? `, ultima visita ${ago(visits[visits.length - 1].at)}` : ''}
          {watched > 0 ? `, video guardato fino al ${Math.round(watched * 100)}%` : ''}.
        </div>
      </div>
      <button className="btn btn-sm" onClick={() => copy(appUrl(`/c/${dl.id}`))}>
        Copia link
      </button>
    </div>
  )
}

function FileCard({ f, notes, editable, onRemove, onReplace }: { f: DFile; notes: number; editable: boolean; onRemove: () => void; onReplace: (file: File) => void }) {
  const { kind, url } = useThumb(f)
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className="file-card">
      <div className="tile-media">
        {kind === 'image' && url && <img src={url} alt="" />}
        {kind === 'video' && url && <video src={url} muted preload="metadata" />}
        <span className="tile-kind">{KIND[kind]}</span>
        {notes > 0 && <span className="tile-count" title="Note aperte">{notes}</span>}
      </div>
      <div className="file-card-body">
        <span className="file-card-name" title={f.path}>
          {f.name}
        </span>
        <span className="muted small">{fmtBytes(f.size)}</span>
      </div>
      {editable && (
        <div className="file-card-actions">
          <button className="link-btn small" onClick={() => input.current?.click()}>
            Sostituisci
          </button>
          <button className="link-btn small danger" onClick={onRemove}>
            Rimuovi
          </button>
          <input ref={input} type="file" hidden onChange={(e) => e.target.files?.[0] && onReplace(e.target.files[0])} />
        </div>
      )}
    </div>
  )
}

function VersionPanel({ dl, set, onPublish }: { dl: Delivery; set: Setter; onPublish: (description: string) => void }) {
  const [over, setOver] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number }>()
  const v = dl.versions[dl.versions.length - 1]
  const [desc, setDesc] = useState(v.n > 1 ? v.description : '')
  const [showOld, setShowOld] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const dirInput = useRef<HTMLInputElement>(null)
  const editable = !v.publishedAt
  const resolved = dl.notes.filter((n) => n.version === v.n - 1 && n.done)

  const store = async (files: File[]) => {
    const ok: DFile[] = []
    setProgress({ done: 0, total: files.length })
    for (const f of files) {
      const id = uid(14)
      await putFile(id, f)
      ok.push({ id, name: f.name, path: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name, type: f.type, size: f.size })
      setProgress((p) => p && { ...p, done: p.done + 1 })
    }
    setProgress(undefined)
    return ok
  }
  const add = async (files: File[]) => {
    const ok = await store(files)
    set((x) => x.versions[x.versions.length - 1].files.push(...ok))
  }
  const replace = async (old: DFile, file: File) => {
    const [nf] = await store([file])
    if (nf) set((x) => {
      const cur = x.versions[x.versions.length - 1]
      cur.files = cur.files.map((f) => (f.id === old.id ? nf : f))
    })
  }
  const openNotes = (f: DFile) => dl.notes.filter((n) => n.fileId === f.id && !n.done).length

  return (
    <div className="card col version-panel">
      <div className="row between wrap">
        <div>
          <h2 style={{ margin: 0, fontSize: '1.2rem' }}>Versione {v.n}</h2>
          <div className="muted small">
            {editable ? 'Bozza: il cliente non la vede ancora.' : `Pubblicata il ${fmtDateTime(v.publishedAt)}${v.description && v.n > 1 ? `: ${v.description}` : ''}`}
          </div>
        </div>
        {editable && v.files.length > 0 && (
          <div className="row">
            <button className="btn btn-sm" onClick={() => fileInput.current?.click()}>
              Aggiungi file
            </button>
            <button className="btn btn-sm" onClick={() => dirInput.current?.click()}>
              Aggiungi cartella
            </button>
          </div>
        )}
      </div>

      {editable && (
        <div
          className={`dropzone ${over ? 'over' : ''} ${v.files.length ? 'slim' : ''}`}
          onDragOver={(e) => {
            e.preventDefault()
            setOver(true)
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault()
            setOver(false)
            add([...e.dataTransfer.files])
          }}
          onClick={() => fileInput.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && fileInput.current?.click()}
        >
          {progress ? (
            <div className="upload-progress">
              <b>
                Carico {progress.done + 1 > progress.total ? progress.total : progress.done + 1} di {progress.total}…
              </b>
              <div className="meter">
                <div style={{ width: `${(progress.done / progress.total) * 100}%` }} />
              </div>
            </div>
          ) : v.files.length ? (
            <span>Trascina qui altri file</span>
          ) : (
            <>
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
              </svg>
              <b>Trascina qui video, foto e PDF</b>
              <div className="small">oppure clicca per sceglierli.</div>
              <button
                className="btn btn-sm"
                style={{ marginTop: 12 }}
                onClick={(e) => {
                  e.stopPropagation()
                  dirInput.current?.click()
                }}
              >
                Carica una cartella intera
              </button>
            </>
          )}
        </div>
      )}
      <input ref={fileInput} type="file" multiple hidden onChange={(e) => e.target.files && add([...e.target.files])} />
      <input ref={dirInput} type="file" hidden multiple {...({ webkitdirectory: '' } as Record<string, string>)} onChange={(e) => e.target.files && add([...e.target.files])} />

      {v.files.length > 0 && (
        <div className="file-grid">
          {v.files.map((f) => (
            <FileCard
              key={f.id}
              f={f}
              notes={openNotes(f)}
              editable={editable}
              onRemove={() => set((x) => (x.versions[x.versions.length - 1].files = v.files.filter((y) => y.id !== f.id)))}
              onReplace={(file) => replace(f, file)}
            />
          ))}
        </div>
      )}

      {editable && (
        <div className="publish-box">
          {v.n > 1 && (
            <label className="field">
              Cosa è cambiato rispetto alla versione {v.n - 1}
              <textarea className="input" rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Es. Intro più corta, musica nuova, logo finale più grande" />
              {resolved.length > 0 && !desc && (
                <button type="button" className="link-btn small" style={{ alignSelf: 'flex-start' }} onClick={() =>
                    setDesc(
                      'Sistemato quanto chiesto: ' +
                        resolved.map((n) => `«${n.text.replace(/\.$/, '')}»${n.time !== undefined ? ` (${fmtTime(n.time)})` : ''}`).join(', ') +
                        '.',
                    )
                  }
                >
                  {resolved.length === 1 ? 'Scrivilo dalla nota sistemata' : `Scrivilo dalle ${resolved.length} note sistemate`}
                </button>
              )}
            </label>
          )}
          <div className="row between wrap">
            <span className="muted small">{v.files.length ? `${v.files.length} file, ${fmtBytes(v.files.reduce((s, f) => s + f.size, 0))}` : 'Aggiungi almeno un file per pubblicare.'}</span>
            <button className="btn btn-primary" disabled={v.files.length === 0 || !!progress} onClick={() => onPublish(desc)}>
              Pubblica e invia
            </button>
          </div>
        </div>
      )}

      {dl.versions.length > 1 && (
        <div className="old-versions">
          <button className="link-btn small" onClick={() => setShowOld(!showOld)} aria-expanded={showOld}>
            {showOld ? 'Nascondi' : 'Mostra'} le versioni precedenti ({dl.versions.length - 1})
          </button>
          {showOld &&
            dl.versions
              .slice(0, -1)
              .reverse()
              .map((ver) => (
                <div key={ver.n} className="row between small" style={{ padding: '6px 0', borderTop: '1px solid var(--border)' }}>
                  <span>
                    <b>Versione {ver.n}</b> <span className="muted">{ver.description}</span>
                  </span>
                  <span className="muted">
                    {ver.files.length} file, {fmtDate(ver.publishedAt || dl.createdAt)}
                  </span>
                </div>
              ))}
        </div>
      )}
    </div>
  )
}

function ClientNotes({ dl, set }: { dl: Delivery; set: Setter }) {
  const [all, setAll] = useState(false)
  const files = new Map(dl.versions.flatMap((v) => v.files).map((f) => [f.id, f]))
  const shown = dl.notes.filter((n) => all || !n.done)
  const open = dl.notes.filter((n) => !n.done).length
  const groups = new Map<string, DNote[]>()
  for (const n of [...shown].sort((a, b) => b.version - a.version || (a.time ?? 1e9) - (b.time ?? 1e9))) {
    const key = `Versione ${n.version}${n.fileId && files.get(n.fileId) ? `, ${files.get(n.fileId)!.name}` : ', nota generale'}`
    groups.set(key, [...(groups.get(key) || []), n])
  }
  return (
    <div className="side-block col">
      <div className="row between">
        <h3>Note del cliente {open > 0 && <span className="badge warn">{open === 1 ? '1 aperta' : `${open} aperte`}</span>}</h3>
        {dl.notes.length > open && (
          <button className="link-btn small" onClick={() => setAll(!all)}>
            {all ? 'Solo aperte' : 'Mostra tutte'}
          </button>
        )}
      </div>
      {dl.notes.length === 0 && <p className="muted small" style={{ margin: 0 }}>Quando il cliente commenta un file, le note arrivano qui, con il punto esatto del video.</p>}
      {dl.notes.length > 0 && shown.length === 0 && <p className="muted small" style={{ margin: 0 }}>Hai sistemato tutte le note.</p>}
      {[...groups].map(([g, notes]) => (
        <div key={g} className="note-group">
          <div className="muted small">{g}</div>
          {notes.map((n) => (
            <label key={n.id} className={`owner-note ${n.done ? 'done' : ''}`}>
              <input type="checkbox" checked={n.done} onChange={() => set((x) => (x.notes.find((y) => y.id === n.id)!.done = !n.done))} aria-label="Sistemata" />
              <span>
                <span className="small">
                  <b>{n.author}</b> {n.time !== undefined && <span className="note-time">{fmtTime(n.time)}</span>} <span className="muted">{ago(n.at)}</span>
                </span>
                <span className="note-text">{n.text}</span>
              </span>
            </label>
          ))}
        </div>
      ))}
    </div>
  )
}

function Activity({ dl }: { dl: Delivery }) {
  const [more, setMore] = useState(false)
  const count = (t: string) => dl.events.filter((e) => e.type === t).length
  const watched = Math.max(0, ...dl.events.filter((e) => e.type === 'progress').map((e) => e.value || 0))
  const LABEL = { visit: 'Aperta', play: 'Video avviato', download: 'Download', approve: 'Approvata', changes: 'Modifiche richieste', progress: '' }
  const events = [...dl.events].filter((e) => e.type !== 'progress').reverse()
  return (
    <div className="side-block col">
      <h3>Attività</h3>
      <div className="mini-stats">
        <div>
          <b>{count('visit')}</b>
          <span>visite</span>
        </div>
        <div>
          <b>{Math.round(watched * 100)}%</b>
          <span>video visto</span>
        </div>
        <div>
          <b>{count('download')}</b>
          <span>download</span>
        </div>
      </div>
      {events.length === 0 && <p className="muted small" style={{ margin: 0 }}>Nessuna attività ancora.</p>}
      {events.slice(0, more ? 40 : 4).map((e, i) => (
        <div key={i} className="row between small">
          <span>
            {LABEL[e.type]} <span className="muted">da {e.device}</span>
          </span>
          <span className="muted">{ago(e.at)}</span>
        </div>
      ))}
      {events.length > 4 && (
        <button className="link-btn small" style={{ alignSelf: 'flex-start' }} onClick={() => setMore(!more)}>
          {more ? 'Mostra meno' : `Mostra tutto (${events.length})`}
        </button>
      )}
    </div>
  )
}

function Access({ dl, set }: { dl: Delivery; set: Setter }) {
  const max = 365
  return (
    <details className="side-block access">
      <summary>
        <h3>Cliente e link</h3>
        <span className="muted small">
          {dl.clientName || 'Cliente da indicare'}, fino al {fmtDate(dl.expiresAt)}
          {dl.password ? ', con password' : ''}
        </span>
      </summary>
      <div className="col" style={{ marginTop: 12 }}>
        <label className="field">
          Cliente
          <input className="input" value={dl.clientName} onChange={(e) => set((x) => (x.clientName = e.target.value))} placeholder="Nome o azienda" />
        </label>
        <label className="field">
          Email
          <input className="input" type="email" value={dl.clientEmail} onChange={(e) => set((x) => (x.clientEmail = e.target.value))} />
        </label>
        <label className="field">
          Telefono (per WhatsApp)
          <input className="input" type="tel" value={dl.clientPhone} onChange={(e) => set((x) => (x.clientPhone = e.target.value))} />
        </label>
        <label className="field">
          Messaggio in cima alla pagina
          <textarea className="input" rows={2} value={dl.message} onChange={(e) => set((x) => (x.message = e.target.value))} />
        </label>
        <label className="field">
          Link valido fino al
          <input
            className="input"
            type="date"
            value={dl.expiresAt.slice(0, 10)}
            max={addDays(max).slice(0, 10)}
            onChange={(e) => e.target.value && set((x) => (x.expiresAt = new Date(e.target.value + 'T23:59:59').toISOString()))}
          />
          <span className="chips">
            {[7, 30, max].filter((n, i, a) => n <= max && a.indexOf(n) === i).map((n) => (
              <button key={n} type="button" className="chip" onClick={() => set((x) => (x.expiresAt = addDays(n)))}>
                {n} giorni
              </button>
            ))}
          </span>
        </label>
        <label className="field">
          Password
          <input className="input" value={dl.password || ''} onChange={(e) => set((x) => (x.password = e.target.value || undefined))} placeholder="Nessuna: basta il link" />
        </label>
        <div className="grid g2">
          <label className="field">
            Lingua
            <select className="input" value={dl.language} onChange={(e) => set((x) => (x.language = e.target.value as 'it' | 'en'))}>
              <option value="it">Italiano</option>
              <option value="en">English</option>
            </select>
          </label>
          <label className="field">
            Sfondo
            <select className="input" value={dl.theme} onChange={(e) => set((x) => (x.theme = e.target.value as 'light' | 'dark'))}>
              <option value="light">Chiaro</option>
              <option value="dark">Scuro</option>
            </select>
          </label>
        </div>
        {dl.docId && (
          <Link className="small" to={`/app/doc/${dl.docId}`}>
            Apri il preventivo firmato collegato
          </Link>
        )}
      </div>
    </details>
  )
}
