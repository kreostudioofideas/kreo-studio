import JSZip from 'jszip'
import { useEffect, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { fileUrl, getFile, triggerDownload } from '../lib/files'
import { notify, now, uid, update, useDB } from '../lib/store'
import type { DEvent, DFile, DNote, Delivery, User } from '../lib/types'
import { deviceInfo, fileKind, fmtBytes, fmtDate, fmtDateTime, fmtTime } from '../lib/util'

const T = {
  it: {
    notFoundTitle: 'Questa consegna non è più disponibile',
    notFound: 'Il link potrebbe essere stato ritirato. Chiedi a chi te l’ha mandato di inviartene uno nuovo.',
    expiredTitle: 'Il link è scaduto',
    expired: (d: string, who: string) => `I file erano disponibili fino al ${d}. Scrivi a ${who} per riaverli.`,
    notReady: 'I file non sono ancora pronti. Riceverai un messaggio quando lo saranno.',
    password: 'Inserisci la password che hai ricevuto per vedere i file.',
    enter: 'Apri',
    wrong: 'La password non è corretta.',
    approve: 'Approva',
    changes: 'Chiedi modifiche',
    downloadAll: 'Scarica tutto',
    zipping: 'Preparo lo zip…',
    download: 'Scarica',
    version: 'Versione',
    of: 'di',
    latest: 'ultima',
    until: (d: string) => `Disponibile fino al ${d}`,
    changed: 'Cosa è cambiato',
    notes: 'Note',
    thisFile: 'Questo file',
    all: 'Tutte',
    noNotes: 'Nessuna nota. Scrivi qui cosa cambieresti: chi ti ha mandato i file la riceve subito.',
    noNotesFile: 'Nessuna nota su questo file.',
    yourName: 'Il tuo nome',
    placeholder: 'Scrivi una nota…',
    at: (t: string) => `al punto ${t}`,
    general: 'Nota generale',
    send: 'Invia nota',
    done: 'Sistemata',
    ask: 'Cosa ne pensi?',
    askSub: (n: number) => (n ? `Hai lasciato ${n} ${n === 1 ? 'nota' : 'note'} su questa versione.` : 'Guarda i file, lascia note se serve, poi approva.'),
    approvedOn: (d: string) => `Hai approvato questa versione il ${d}.`,
    changesOn: 'Hai chiesto delle modifiche. Riceverai un messaggio quando arriva la nuova versione.',
    approveTitle: (n: number) => `Approvi la versione ${n}?`,
    approveBody: (who: string) => `${who} riceve la tua approvazione e considera il lavoro concluso.`,
    approveMsg: 'Vuoi aggiungere un messaggio? (facoltativo)',
    confirmApprove: 'Sì, approvo',
    changesTitle: 'Cosa vorresti cambiare?',
    changesList: 'Le tue note su questa versione',
    changesMore: 'Altro da aggiungere',
    changesHint: 'Scrivi almeno una nota o un messaggio.',
    sendChanges: 'Invia la richiesta',
    cancel: 'Annulla',
    close: 'Chiudi',
    prev: 'File precedente',
    next: 'File successivo',
    files: (n: number) => `${n} ${n === 1 ? 'file' : 'file'}`,
    openFile: 'Apri il file',
    speed: 'Velocità',
  },
  en: {
    notFoundTitle: 'This delivery is no longer available',
    notFound: 'The link may have been withdrawn. Ask the sender for a new one.',
    expiredTitle: 'This link has expired',
    expired: (d: string, who: string) => `The files were available until ${d}. Write to ${who} to get them again.`,
    notReady: 'The files are not ready yet. You’ll get a message when they are.',
    password: 'Enter the password you received to see the files.',
    enter: 'Open',
    wrong: 'That password is not correct.',
    approve: 'Approve',
    changes: 'Request changes',
    downloadAll: 'Download all',
    zipping: 'Preparing zip…',
    download: 'Download',
    version: 'Version',
    of: 'of',
    latest: 'latest',
    until: (d: string) => `Available until ${d}`,
    changed: 'What changed',
    notes: 'Notes',
    thisFile: 'This file',
    all: 'All',
    noNotes: 'No notes yet. Write what you’d change here: the sender gets it right away.',
    noNotesFile: 'No notes on this file.',
    yourName: 'Your name',
    placeholder: 'Write a note…',
    at: (t: string) => `at ${t}`,
    general: 'General note',
    send: 'Send note',
    done: 'Fixed',
    ask: 'What do you think?',
    askSub: (n: number) => (n ? `You left ${n} ${n === 1 ? 'note' : 'notes'} on this version.` : 'Look at the files, leave notes if needed, then approve.'),
    approvedOn: (d: string) => `You approved this version on ${d}.`,
    changesOn: 'You requested changes. You’ll get a message when the new version is ready.',
    approveTitle: (n: number) => `Approve version ${n}?`,
    approveBody: (who: string) => `${who} gets your approval and considers the work done.`,
    approveMsg: 'Add a message? (optional)',
    confirmApprove: 'Yes, approve',
    changesTitle: 'What would you like to change?',
    changesList: 'Your notes on this version',
    changesMore: 'Anything else',
    changesHint: 'Write at least one note or a message.',
    sendChanges: 'Send request',
    cancel: 'Cancel',
    close: 'Close',
    prev: 'Previous file',
    next: 'Next file',
    files: (n: number) => `${n} ${n === 1 ? 'file' : 'files'}`,
    openFile: 'Open file',
    speed: 'Speed',
  },
}
type Dict = (typeof T)['it']

function useBlobUrl(id?: string) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    setUrl(undefined)
    if (id) fileUrl(id).then(setUrl)
  }, [id])
  return url
}

const KIND_LABEL = { video: 'Video', image: 'Foto', pdf: 'PDF', audio: 'Audio', other: 'File' }

function Tile({ f, on, notes, onClick }: { f: DFile; on: boolean; notes: number; onClick: () => void }) {
  const kind = fileKind(f.type, f.name)
  const url = useBlobUrl(kind === 'image' || kind === 'video' ? f.id : undefined)
  return (
    <button type="button" className={`tile ${on ? 'on' : ''}`} onClick={onClick} aria-pressed={on} title={f.name}>
      <span className="tile-media">
        {kind === 'image' && url && <img src={url} alt="" loading="lazy" />}
        {kind === 'video' && url && <video src={url} muted preload="metadata" />}
        {kind !== 'image' && <span className="tile-kind">{KIND_LABEL[kind]}</span>}
      </span>
      <span className="tile-name">{f.name}</span>
      {notes > 0 && <span className="tile-count">{notes}</span>}
    </button>
  )
}

export default function PublicDelivery() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const preview = params.has('anteprima')
  const d = useDB()
  const dl = d.deliveries.find((x) => x.id === id)
  const owner = d.users.find((u) => u.id === dl?.ownerId)
  const t = T[dl?.language || 'it']
  const unlockKey = `firmalo:unlock:${id}`
  const [unlocked, setUnlocked] = useState(() => Number(localStorage.getItem(unlockKey) || 0) > Date.now())
  const [pw, setPw] = useState('')
  const [pwErr, setPwErr] = useState(false)
  const tracked = useRef(false)

  const log = (type: DEvent['type'], extra: Partial<DEvent> = {}) => {
    if (preview || !dl) return
    const { device, place } = deviceInfo()
    update((db) => db.deliveries.find((x) => x.id === dl.id)?.events.push({ type, at: now(), device, place, ...extra }))
  }

  useEffect(() => {
    if (!dl || preview || tracked.current || (dl.password && !unlocked)) return
    tracked.current = true
    log('visit')
  }, [dl?.id, unlocked])

  const shell = (children: React.ReactNode) => (
    <div className="client-page dl-page" data-theme={dl?.theme || 'light'} style={{ ['--accent' as string]: owner?.color || undefined }}>
      {children}
    </div>
  )

  if (!dl || !owner)
    return shell(
      <div className="empty" style={{ paddingTop: 120 }}>
        <h2>{T.it.notFoundTitle}</h2>
        <p>{T.it.notFound}</p>
      </div>,
    )
  if (!preview && new Date(dl.expiresAt) < new Date())
    return shell(
      <div className="empty" style={{ paddingTop: 120 }}>
        <h2>{t.expiredTitle}</h2>
        <p>{t.expired(fmtDate(dl.expiresAt, dl.language), owner.brandName)}</p>
        <a className="btn btn-primary" href={`mailto:${owner.email}?subject=${encodeURIComponent(dl.title)}`}>
          {owner.email}
        </a>
      </div>,
    )
  if (dl.password && !unlocked && !preview)
    return shell(
      <div style={{ display: 'grid', placeItems: 'center', minHeight: '100vh', padding: 16 }}>
        <form
          className="card col"
          style={{ width: '100%', maxWidth: 360 }}
          onSubmit={(e) => {
            e.preventDefault()
            if (pw === dl.password) {
              localStorage.setItem(unlockKey, String(Date.now() + 7 * 864e5))
              setUnlocked(true)
            } else setPwErr(true)
          }}
        >
          <span className="client-brand" style={{ color: owner.color }}>
            {owner.logo ? <img src={owner.logo} alt={owner.brandName} /> : owner.brandName}
          </span>
          <h2 style={{ margin: 0 }}>{dl.title}</h2>
          <p className="muted" style={{ margin: 0 }}>
            {t.password}
          </p>
          <input className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus aria-label="Password" />
          {pwErr && <p className="form-error">{t.wrong}</p>}
          <button className="btn btn-primary btn-lg">{t.enter}</button>
        </form>
      </div>,
    )

  return shell(<Viewer dl={dl} owner={owner} t={t} preview={preview} log={log} />)
}

function Viewer({ dl, owner, t, preview, log }: { dl: Delivery; owner: User; t: Dict; preview: boolean; log: (type: DEvent['type'], extra?: Partial<DEvent>) => void }) {
  const published = dl.versions.filter((v) => v.publishedAt || preview)
  const [vn, setVn] = useState<number>()
  const version = published.find((v) => v.n === vn) || published[published.length - 1]
  const files = version?.files || []
  const [fid, setFid] = useState<string>()
  const file = files.find((f) => f.id === fid) || files[0]
  const kind = file ? fileKind(file.type, file.name) : 'other'
  const url = useBlobUrl(file?.id)
  const videoRef = useRef<HTMLVideoElement>(null)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [zipping, setZipping] = useState(false)
  const [sheet, setSheet] = useState<'approve' | 'changes'>()
  const lastProgress = useRef(0)
  const isLatest = version && version.n === published[published.length - 1]?.n

  useEffect(() => {
    lastProgress.current = 0
    setTime(0)
    setDuration(0)
  }, [file?.id])

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || sheet) return
      const i = files.findIndex((f) => f.id === file?.id)
      if (e.key === 'ArrowRight' && kind !== 'video' && i < files.length - 1) setFid(files[i + 1].id)
      if (e.key === 'ArrowLeft' && kind !== 'video' && i > 0) setFid(files[i - 1].id)
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [files, file?.id, kind, sheet])

  if (!version || files.length === 0)
    return (
      <div className="empty" style={{ paddingTop: 120 }}>
        <h2>{dl.title}</h2>
        <p>{t.notReady}</p>
      </div>
    )

  const notes = dl.notes.filter((n) => n.version === version.n)
  const myNotes = notes.filter((n) => !n.done)
  const idx = files.findIndex((f) => f.id === file.id)

  const download = async (f: DFile) => {
    const u = await fileUrl(f.id)
    if (u) triggerDownload(u, f.name)
    log('download', { fileId: f.id })
  }
  const downloadAll = async () => {
    setZipping(true)
    const zip = new JSZip()
    for (const f of files) {
      const b = await getFile(f.id)
      if (b) zip.file(f.path, b)
    }
    const blob = await zip.generateAsync({ type: 'blob' })
    triggerDownload(URL.createObjectURL(blob), `${dl.title.replace(/[^\w\- ]+/g, '')} v${version.n}.zip`)
    log('download')
    setZipping(false)
  }
  const seek = (n: DNote) => {
    if (n.fileId && n.fileId !== file.id) setFid(n.fileId)
    if (n.time === undefined) return
    setTimeout(() => {
      if (videoRef.current) {
        videoRef.current.currentTime = n.time!
        videoRef.current.pause()
      }
    }, n.fileId !== file.id ? 300 : 0)
  }

  const decision = dl.events.filter((e) => e.type === 'approve' || e.type === 'changes').pop()
  const decidedHere = decision && version.publishedAt && decision.at > version.publishedAt

  return (
    <>
      <header className="client-top">
        <div className="client-top-in" style={{ maxWidth: 1240 }}>
          <span className="client-brand" style={{ color: owner.color }}>
            {owner.logo ? <img src={owner.logo} alt={owner.brandName} /> : owner.brandName}
          </span>
          <span className="client-status">
            {published.length > 1 ? (
              <select className="input version-select" value={version.n} onChange={(e) => setVn(Number(e.target.value))} aria-label={t.version}>
                {[...published].reverse().map((v, i) => (
                  <option key={v.n} value={v.n}>
                    {t.version} {v.n} {i === 0 ? `(${t.latest})` : ''}
                  </option>
                ))}
              </select>
            ) : (
              <span className="muted small">{t.until(fmtDate(dl.expiresAt, dl.language))}</span>
            )}
          </span>
          <span className="client-actions">
            <button className="btn btn-sm" onClick={downloadAll} disabled={zipping}>
              {zipping ? t.zipping : `${t.downloadAll} (${fmtBytes(files.reduce((s, f) => s + f.size, 0))})`}
            </button>
          </span>
        </div>
      </header>
      {preview && <div className="preview-strip">Anteprima: le visite e i download non vengono registrati.</div>}

      <main className="dl-main">
        <div className="dl-intro">
          <h1>{dl.title}</h1>
          {dl.message && <p className="muted">{dl.message}</p>}
          {version.n > 1 && version.description && (
            <p className="dl-changed">
              <b>
                {t.changed} ({t.version.toLowerCase()} {version.n}):
              </b>{' '}
              {version.description}
            </p>
          )}
        </div>

        <div className="dl-grid">
          <section className="stage-wrap">
            <div className={`stage stage-${kind}`}>
              {kind === 'video' && (
                <video
                  key={file.id}
                  ref={videoRef}
                  src={url}
                  controls
                  playsInline
                  onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
                  onTimeUpdate={(e) => {
                    const el = e.currentTarget
                    setTime(el.currentTime)
                    const p = el.duration ? el.currentTime / el.duration : 0
                    if (p - lastProgress.current >= 0.25) {
                      lastProgress.current = Math.floor(p * 4) / 4
                      log('progress', { fileId: file.id, value: lastProgress.current })
                    }
                  }}
                  onPlay={() => log('play', { fileId: file.id })}
                  onEnded={() => idx < files.length - 1 && fileKind(files[idx + 1].type, files[idx + 1].name) === 'video' && setFid(files[idx + 1].id)}
                />
              )}
              {kind === 'image' && url && <img src={url} alt={file.name} onDoubleClick={(e) => e.currentTarget.requestFullscreen?.()} />}
              {kind === 'audio' && url && <audio src={url} controls style={{ width: '80%' }} />}
              {kind === 'pdf' && url && <iframe src={url} title={file.name} />}
              {kind === 'other' && (
                <div className="stage-file">
                  <span className="tile-kind">{KIND_LABEL[kind]}</span>
                  <b>{file.name}</b>
                  <span className="muted small">{fmtBytes(file.size)}</span>
                  <button className="btn btn-primary" onClick={() => download(file)}>
                    {t.download}
                  </button>
                </div>
              )}
              {files.length > 1 && kind !== 'video' && (
                <>
                  <button className="stage-nav prev" aria-label={t.prev} disabled={idx === 0} onClick={() => setFid(files[idx - 1].id)}>
                    ‹
                  </button>
                  <button className="stage-nav next" aria-label={t.next} disabled={idx === files.length - 1} onClick={() => setFid(files[idx + 1].id)}>
                    ›
                  </button>
                </>
              )}
            </div>

            {kind === 'video' && duration > 0 && (
              <div className="note-track" aria-label={t.notes}>
                <div className="note-track-progress" style={{ width: `${(time / duration) * 100}%` }} />
                {notes
                  .filter((n) => n.fileId === file.id && n.time !== undefined)
                  .map((n) => (
                    <button
                      key={n.id}
                      className={`note-pin ${n.done ? 'done' : ''}`}
                      style={{ left: `${(n.time! / duration) * 100}%` }}
                      title={`${fmtTime(n.time!)} ${n.author}: ${n.text}`}
                      aria-label={`${fmtTime(n.time!)}: ${n.text}`}
                      onClick={() => seek(n)}
                    />
                  ))}
              </div>
            )}

            <div className="stage-meta">
              <span className="small">
                <b>{file.name}</b> <span className="muted">{fmtBytes(file.size)}</span>
              </span>
              <span className="row" style={{ gap: 6 }}>
                {kind === 'video' && (
                  <select
                    className="input"
                    style={{ width: 'auto', padding: '4px 8px' }}
                    aria-label={t.speed}
                    defaultValue="1"
                    onChange={(e) => videoRef.current && (videoRef.current.playbackRate = Number(e.target.value))}
                  >
                    {['0.5', '1', '1.25', '1.5', '2'].map((s) => (
                      <option key={s} value={s}>
                        {s}×
                      </option>
                    ))}
                  </select>
                )}
                <button className="btn btn-sm" onClick={() => download(file)}>
                  {t.download}
                </button>
              </span>
            </div>

            {files.length > 1 && (
              <div className="filmstrip" role="list" aria-label={t.files(files.length)}>
                {files.map((f) => (
                  <Tile key={f.id} f={f} on={f.id === file.id} notes={notes.filter((n) => n.fileId === f.id && !n.done).length} onClick={() => setFid(f.id)} />
                ))}
              </div>
            )}
          </section>

          <NotesPanel dl={dl} t={t} preview={preview} file={file} kind={kind} versionN={version.n} notes={notes} time={time} videoRef={videoRef} onSeek={seek} />
        </div>
      </main>

      {isLatest && (
        <div className="sign-bar">
          <div className="sign-bar-in" style={{ maxWidth: 1240 }}>
            <div className="sign-bar-text">
              {dl.status === 'approved' && decidedHere ? (
                <b className="ok-text">{t.approvedOn(fmtDateTime(decision!.at, dl.language))}</b>
              ) : dl.status === 'changes' && decidedHere ? (
                <span>{t.changesOn}</span>
              ) : (
                <>
                  <b>{t.ask}</b>
                  <span className="muted small">{t.askSub(myNotes.length)}</span>
                </>
              )}
            </div>
            {!(dl.status === 'approved' && decidedHere) && (
              <>
                <button className="btn btn-lg" onClick={() => setSheet('changes')}>
                  {t.changes}
                </button>
                <button className="btn btn-primary btn-lg" onClick={() => setSheet('approve')}>
                  {t.approve}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {sheet && (
        <DecisionSheet
          kind={sheet}
          dl={dl}
          owner={owner}
          t={t}
          preview={preview}
          versionN={version.n}
          notes={myNotes}
          files={files}
          onDone={(type) => {
            log(type)
            setSheet(undefined)
          }}
          onClose={() => setSheet(undefined)}
        />
      )}
    </>
  )
}

function NotesPanel({
  dl,
  t,
  preview,
  file,
  kind,
  versionN,
  notes,
  time,
  videoRef,
  onSeek,
}: {
  dl: Delivery
  t: Dict
  preview: boolean
  file: DFile
  kind: string
  versionN: number
  notes: DNote[]
  time: number
  videoRef: React.RefObject<HTMLVideoElement>
  onSeek: (n: DNote) => void
}) {
  const [author, setAuthor] = useState(() => localStorage.getItem('firmalo:author') || dl.clientName || '')
  const [askName, setAskName] = useState(() => !localStorage.getItem('firmalo:author'))
  const [text, setText] = useState('')
  const [scope, setScope] = useState<'file' | 'all'>('file')
  const [pinTime, setPinTime] = useState(true)
  const listRef = useRef<HTMLDivElement>(null)
  const shown = (scope === 'file' ? notes.filter((n) => n.fileId === file.id) : notes).slice().sort((a, b) => (a.time ?? 1e9) - (b.time ?? 1e9) || a.at.localeCompare(b.at))
  const isVideo = kind === 'video'

  const send = () => {
    if (!text.trim() || !author.trim()) return
    localStorage.setItem('firmalo:author', author.trim())
    setAskName(false)
    const at = isVideo && pinTime ? (videoRef.current?.currentTime ?? time) : undefined
    update((db) =>
      db.deliveries.find((x) => x.id === dl.id)!.notes.push({ id: uid(), author: author.trim(), text: text.trim(), version: versionN, fileId: file.id, time: at, done: false, at: now() }),
    )
    if (!preview) notify(dl.ownerId, `${author.trim()} ha lasciato una nota su «${dl.title}»`, `/app/consegne/${dl.id}`)
    setText('')
    setScope('file')
    requestAnimationFrame(() => listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' }))
  }

  return (
    <aside className="notes-panel">
      <div className="notes-head">
        <h3>{t.notes}</h3>
        <div className="seg" role="tablist">
          <button role="tab" aria-selected={scope === 'file'} className={scope === 'file' ? 'on' : ''} onClick={() => setScope('file')}>
            {t.thisFile}
          </button>
          <button role="tab" aria-selected={scope === 'all'} className={scope === 'all' ? 'on' : ''} onClick={() => setScope('all')}>
            {t.all} ({notes.length})
          </button>
        </div>
      </div>
      <div className="notes-list" ref={listRef}>
        {shown.length === 0 && <p className="muted small">{notes.length === 0 ? t.noNotes : t.noNotesFile}</p>}
        {shown.map((n) => (
          <div key={n.id} className={`note ${n.done ? 'done' : ''}`}>
            <div className="note-meta">
              <b>{n.author}</b>
              {n.time !== undefined && (
                <button className="note-time" onClick={() => onSeek(n)}>
                  {fmtTime(n.time)}
                </button>
              )}
              {scope === 'all' && n.fileId && n.fileId !== file.id && (
                <button className="link-btn small" onClick={() => onSeek(n)}>
                  {dl.versions.flatMap((v) => v.files).find((f) => f.id === n.fileId)?.name}
                </button>
              )}
              {n.done && <span className="badge ok">{t.done}</span>}
            </div>
            <div className="note-text">{n.text}</div>
          </div>
        ))}
      </div>
      <form
        className="note-compose"
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
      >
        {askName && <input className="input" placeholder={t.yourName} value={author} onChange={(e) => setAuthor(e.target.value)} aria-label={t.yourName} />}
        <textarea
          className="input"
          rows={2}
          placeholder={t.placeholder}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onFocus={() => videoRef.current?.pause()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send()
          }}
          aria-label={t.placeholder}
        />
        <div className="row between">
          {isVideo ? (
            <button type="button" className={`chip ${pinTime ? 'on' : ''}`} onClick={() => setPinTime(!pinTime)} aria-pressed={pinTime}>
              {pinTime ? t.at(fmtTime(time)) : t.general}
            </button>
          ) : (
            <span className="muted small">{file.name.length > 28 ? file.name.slice(0, 26) + '…' : file.name}</span>
          )}
          <button className="btn btn-primary btn-sm" disabled={!text.trim() || !author.trim()}>
            {t.send}
          </button>
        </div>
      </form>
    </aside>
  )
}

function DecisionSheet({
  kind,
  dl,
  owner,
  t,
  preview,
  versionN,
  notes,
  files,
  onDone,
  onClose,
}: {
  kind: 'approve' | 'changes'
  dl: Delivery
  owner: User
  t: Dict
  preview: boolean
  versionN: number
  notes: DNote[]
  files: DFile[]
  onDone: (type: 'approve' | 'changes') => void
  onClose: () => void
}) {
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState(false)
  const who = localStorage.getItem('firmalo:author') || dl.clientName || 'Cliente'

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])

  const submit = () => {
    if (kind === 'changes' && !msg.trim() && notes.length === 0) return setErr(true)
    update((db) => {
      const x = db.deliveries.find((y) => y.id === dl.id)!
      x.status = kind === 'approve' ? 'approved' : 'changes'
      if (msg.trim()) x.notes.push({ id: uid(), author: who, text: msg.trim(), version: versionN, done: kind === 'approve', at: now() })
    })
    if (!preview)
      notify(
        dl.ownerId,
        kind === 'approve' ? `${who} ha approvato «${dl.title}» (versione ${versionN})` : `${who} ha chiesto modifiche a «${dl.title}»: ${notes.length + (msg.trim() ? 1 : 0)} note`,
        `/app/consegne/${dl.id}`,
      )
    onDone(kind)
  }

  return (
    <div className="sheet-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="dsheet-title">
        <div className="col">
          <h2 id="dsheet-title">{kind === 'approve' ? t.approveTitle(versionN) : t.changesTitle}</h2>
          {kind === 'approve' && <p className="muted" style={{ margin: 0 }}>{t.approveBody(owner.brandName)}</p>}
          {kind === 'changes' && notes.length > 0 && (
            <div>
              <div className="muted small" style={{ marginBottom: 6 }}>
                {t.changesList}
              </div>
              <ul className="sheet-notes">
                {notes.map((n) => (
                  <li key={n.id}>
                    {n.time !== undefined && <span className="note-time">{fmtTime(n.time)}</span>}{' '}
                    {files.length > 1 && n.fileId && <span className="muted small">{files.find((f) => f.id === n.fileId)?.name}: </span>}
                    {n.text}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <label className="field">
            {kind === 'approve' ? t.approveMsg : t.changesMore}
            <textarea className="input" rows={3} value={msg} onChange={(e) => (setMsg(e.target.value), setErr(false))} autoFocus />
          </label>
          {err && <p className="form-error">{t.changesHint}</p>}
          <div className="row">
            <button className="btn btn-lg" onClick={onClose}>
              {t.cancel}
            </button>
            <button className="btn btn-primary btn-lg grow" onClick={submit}>
              {kind === 'approve' ? t.confirmApprove : t.sendChanges}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
