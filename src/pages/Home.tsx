import { Link, useNavigate } from 'react-router-dom'
import { docStatus, optionTotal, useDB, useMember, useUser } from '../lib/store'
import type { Doc } from '../lib/types'
import { ago, eur, fmtDate } from '../lib/util'

const DAY = 864e5
const withVat = (doc: Doc, net: number) => net * (1 + (doc.vatRate || 0) / 100)
/** What the signed or likely deal is worth, VAT included. */
export function docValue(doc: Doc) {
  const chosen = doc.options.find((o) => o.id === doc.signature?.optionId)
  if (chosen) return withVat(doc, optionTotal(chosen))
  const totals = doc.options.map(optionTotal)
  return totals.length ? withVat(doc, Math.min(...totals)) : 0
}

type Todo = { key: string; tone: 'warn' | 'ink' | 'ok'; title: string; detail: string; to: string; action: string; at: number }

export default function Home() {
  const user = useUser()!
  const member = useMember()
  const d = useDB()
  const nav = useNavigate()
  const docs = d.docs.filter((x) => x.ownerId === user.id)
  const dls = d.deliveries.filter((x) => x.ownerId === user.id)
  const nowMs = Date.now()
  const todos: Todo[] = []

  for (const doc of docs) {
    const st = docStatus(doc)
    const who = doc.clientName || 'Il cliente'
    const link = `/app/doc/${doc.id}`
    if (st === 'sent' && doc.expiresAt) {
      const left = Math.ceil((new Date(doc.expiresAt).getTime() - nowMs) / DAY)
      if (left <= 3)
        todos.push({ key: 'exp' + doc.id, tone: 'warn', title: `«${doc.title}» scade ${left <= 0 ? 'oggi' : left === 1 ? 'domani' : `tra ${left} giorni`}`, detail: `${who} non ha ancora firmato. Puoi prorogarlo o scrivergli.`, to: link, action: 'Apri', at: nowMs + left })
    }
    if (st === 'sent' && doc.opens.length >= 2)
      todos.push({ key: 'hot' + doc.id, tone: 'ink', title: `${who} ha aperto «${doc.title}» ${doc.opens.length} volte`, detail: `Ultima volta ${ago(doc.opens[doc.opens.length - 1].at)}, ma non ha firmato. Buon momento per sentirlo.`, to: link, action: 'Apri', at: new Date(doc.opens[doc.opens.length - 1].at).getTime() })
    else if (st === 'sent' && doc.opens.length === 0 && doc.sentAt && nowMs - new Date(doc.sentAt).getTime() > 2 * DAY)
      todos.push({ key: 'cold' + doc.id, tone: 'warn', title: `${who} non ha ancora aperto «${doc.title}»`, detail: `Inviato ${ago(doc.sentAt)}. Forse il messaggio è finito altrove: mandalo di nuovo.`, to: link, action: 'Invia di nuovo', at: new Date(doc.sentAt).getTime() })
    if (st === 'draft' && doc.options.some((o) => o.items.some((i) => i.price)))
      todos.push({ key: 'draft' + doc.id, tone: 'ink', title: `«${doc.title}» è ancora una bozza`, detail: `Modificata ${ago(doc.updatedAt)}${doc.clientName ? `, per ${doc.clientName}` : ''}. Quando è pronta, inviala.`, to: link, action: 'Continua', at: new Date(doc.updatedAt).getTime() })
    if (st === 'signed' && doc.signature && !dls.some((x) => x.docId === doc.id) && nowMs - new Date(doc.signature.signedAt).getTime() < 30 * DAY)
      todos.push({ key: 'sig' + doc.id, tone: 'ok', title: `${doc.signature.name} ha firmato «${doc.title}»`, detail: `${ago(doc.signature.signedAt)}, ${eur(docValue(doc))}. Quando i file sono pronti, prepara la consegna.`, to: `/app/consegne/nuova?doc=${doc.id}`, action: 'Prepara la consegna', at: new Date(doc.signature.signedAt).getTime() })
  }
  for (const dl of dls) {
    const v = dl.versions[dl.versions.length - 1]
    const open = dl.notes.filter((n) => !n.done && n.version === v.n).length
    const link = `/app/consegne/${dl.id}`
    const who = dl.clientName || 'Il cliente'
    if (dl.status === 'changes' && v.publishedAt)
      todos.push({ key: 'chg' + dl.id, tone: 'warn', title: `${who} ha chiesto modifiche a «${dl.title}»`, detail: open ? `${open} ${open === 1 ? 'nota da sistemare' : 'note da sistemare'} sulla versione ${v.n}.` : `Leggi le note sulla versione ${v.n}.`, to: link, action: 'Vedi le note', at: nowMs })
    else if (!v.publishedAt && v.files.length)
      todos.push({ key: 'dlv' + dl.id, tone: 'ink', title: `La versione ${v.n} di «${dl.title}» non è ancora pubblicata`, detail: `${v.files.length} file pronti.`, to: link, action: 'Pubblica', at: new Date(dl.createdAt).getTime() })
    else if (dl.status === 'sent' && open > 0)
      todos.push({ key: 'note' + dl.id, tone: 'ink', title: `${open} ${open === 1 ? 'nuova nota' : 'nuove note'} su «${dl.title}»`, detail: `${who} sta ancora guardando i file.`, to: link, action: 'Leggi', at: nowMs - 1 })
  }
  const order = { warn: 0, ink: 1, ok: 2 }
  todos.sort((a, b) => order[a.tone] - order[b.tone] || b.at - a.at)

  const month = new Date()
  month.setDate(1)
  month.setHours(0, 0, 0, 0)
  const signedMonth = docs.filter((x) => x.signature && new Date(x.signature.signedAt) >= month)
  const waiting = docs.filter((x) => docStatus(x) === 'sent')
  const sentEver = docs.filter((x) => x.status !== 'draft')
  const rate = sentEver.length ? Math.round((docs.filter((x) => x.signature).length / sentEver.length) * 100) : 0
  const recent = [...docs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 4)
  const hour = new Date().getHours()
  const hello = hour < 13 ? 'Buongiorno' : hour < 18 ? 'Buon pomeriggio' : 'Buonasera'

  return (
    <>
      <div className="page-head">
        <div>
          <h1>
            {member?.name ? `${hello}, ${member.name.split(' ')[0]}` : hello}
          </h1>
          <p className="muted small">{todos.length ? `${todos.length} ${todos.length === 1 ? 'cosa richiede' : 'cose richiedono'} la tua attenzione.` : 'Niente in sospeso. Ottimo momento per un nuovo preventivo.'}</p>
        </div>
        <Link to="/app/modelli" className="btn btn-primary">
          + Nuovo preventivo
        </Link>
      </div>

      <div className="stats three home-stats">
        <div>
          <div className="muted small">Firmato a {month.toLocaleDateString('it-IT', { month: 'long' })}</div>
          <div className="stat">{eur(signedMonth.reduce((s, x) => s + docValue(x), 0))}</div>
          <div className="muted small">
            {signedMonth.length} {signedMonth.length === 1 ? 'preventivo' : 'preventivi'}, IVA inclusa
          </div>
        </div>
        <div>
          <div className="muted small">In attesa di firma</div>
          <div className="stat">{eur(waiting.reduce((s, x) => s + docValue(x), 0))}</div>
          <div className="muted small">
            {waiting.length} {waiting.length === 1 ? 'preventivo inviato' : 'preventivi inviati'}, contando l’opzione più bassa
          </div>
        </div>
        <div>
          <div className="muted small">Preventivi firmati</div>
          <div className="stat">{rate}%</div>
          <div className="muted small">di quelli che hai inviato</div>
        </div>
      </div>

      <div className="home-grid">
        <section>
          <h2 className="home-h">Da fare</h2>
          <div className="card todo-list" style={{ padding: 0 }}>
            {todos.length === 0 && (
              <div className="empty">
                <p>Quando un cliente apre, firma o commenta qualcosa, lo trovi qui con il passo successivo.</p>
              </div>
            )}
            {todos.map((t) => (
              <div key={t.key} className={`todo ${t.tone}`}>
                <div className="grow">
                  <div className="list-title">{t.title}</div>
                  <div className="muted small">{t.detail}</div>
                </div>
                <button className={`btn btn-sm ${t.tone === 'ok' ? 'btn-primary' : ''}`} onClick={() => nav(t.to)}>
                  {t.action}
                </button>
              </div>
            ))}
          </div>
        </section>
        <section>
          <div className="row between">
            <h2 className="home-h">Ultimi documenti</h2>
            <Link to="/app/documenti" className="small">
              Vedi tutti
            </Link>
          </div>
          <div className="card" style={{ padding: 0 }}>
            {recent.length === 0 && <div className="empty small">Nessun documento ancora.</div>}
            {recent.map((doc) => (
              <Link key={doc.id} to={`/app/doc/${doc.id}`} className="list-row compact">
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="list-title ellipsis">{doc.title}</div>
                  <div className="muted small ellipsis">{doc.clientName || 'Cliente da indicare'}</div>
                </div>
                <StatusText doc={doc} />
              </Link>
            ))}
          </div>
        </section>
      </div>
    </>
  )
}

/** Status in words, coloured by state, for list rows. */
export function StatusText({ doc }: { doc: Doc }) {
  const st = docStatus(doc)
  const text =
    st === 'signed'
      ? `Firmato ${fmtDate(doc.signature!.signedAt)}`
      : st === 'expired'
        ? 'Scaduto'
        : st === 'draft'
          ? 'Bozza'
          : doc.opens.length
            ? `Aperto ${doc.opens.length === 1 ? 'una volta' : `${doc.opens.length} volte`}`
            : 'Inviato, non aperto'
  return <span className={`status-text s-${st}`}>{text}</span>
}
