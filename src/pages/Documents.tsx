import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { StatusText, docValue } from './Home'
import { CategoryPicker } from '../components/Categories'
import { createDoc, docStatus, optionTotal, useDB, useUser } from '../lib/store'
import { KIND_LABEL, TEMPLATES, blankQuote, type Template } from '../lib/templates'
import type { DocContent, DocStatus } from '../lib/types'
import { ago, eur, fmtDate } from '../lib/util'

type Sort = 'recent' | 'value' | 'client'
const FILTERS = { all: 'Tutti', draft: 'Bozze', sent: 'In attesa', signed: 'Firmati', expired: 'Scaduti' } as const

export default function Documents() {
  const user = useUser()!
  const d = useDB()
  const [filter, setFilter] = useState<'all' | DocStatus>('all')
  const [sort, setSort] = useState<Sort>('recent')
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')
  const mine = d.docs.filter((x) => x.ownerId === user.id)
  const usedCats = [...new Set(mine.flatMap((x) => x.categories || []))].sort((a, b) => a.localeCompare(b, 'it'))
  const count = (f: 'all' | DocStatus) => (f === 'all' ? mine.length : mine.filter((x) => docStatus(x) === f).length)
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const docs = mine
    .filter((x) => filter === 'all' || docStatus(x) === filter)
    .filter((x) => !cat || x.categories?.includes(cat))
    .filter((x) => words.every((w) => `${x.title} ${x.clientName} ${x.signature?.name || ''}`.toLowerCase().includes(w)))
    .sort((a, b) =>
      sort === 'value' ? docValue(b) - docValue(a) : sort === 'client' ? (a.clientName || '~').localeCompare(b.clientName || '~', 'it') : b.updatedAt.localeCompare(a.updatedAt),
    )

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Documenti</h1>
          <p className="muted small">{mine.length === 1 ? '1 documento' : `${mine.length} documenti`}</p>
        </div>
        <Link to="/app/modelli" className="btn btn-primary">
          + Nuovo preventivo
        </Link>
      </div>
      <div className="list-tools">
        <input className="input search" type="search" placeholder="Cerca per titolo o cliente" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cerca documenti" />
        <div className="chips" role="group" aria-label="Filtra per stato">
          {(Object.keys(FILTERS) as (keyof typeof FILTERS)[]).map((f) => (
            <button key={f} className={`chip ${filter === f ? 'on' : ''}`} onClick={() => setFilter(f)} aria-pressed={filter === f} disabled={f !== 'all' && count(f) === 0 && filter !== f}>
              {FILTERS[f]} <span className="chip-n">{count(f)}</span>
            </button>
          ))}
        </div>
        {usedCats.length > 0 && (
          <select className="input sort" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Filtra per categoria">
            <option value="">Tutte le categorie</option>
            {usedCats.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        )}
        <select className="input sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Ordina">
          <option value="recent">Più recenti</option>
          <option value="value">Valore più alto</option>
          <option value="client">Cliente A–Z</option>
        </select>
      </div>
      <div className="card" style={{ padding: 0 }}>
        {docs.length === 0 && (
          <div className="empty">
            {mine.length ? (
              <>
                <p>Nessun documento corrisponde.</p>
                <button className="btn" onClick={() => (setQ(''), setFilter('all'), setCat(''))}>
                  Mostra tutti
                </button>
              </>
            ) : (
              <>
                <p>Qui troverai i preventivi che mandi ai clienti, con lo stato di ognuno.</p>
                <Link to="/app/modelli" className="btn btn-primary">
                  Crea il primo preventivo
                </Link>
              </>
            )}
          </div>
        )}
        {docs.map((doc) => {
          const st = docStatus(doc)
          const value = docValue(doc)
          const last = doc.opens[doc.opens.length - 1]
          const left = doc.expiresAt ? Math.ceil((new Date(doc.expiresAt).getTime() - Date.now()) / 864e5) : 99
          const detail =
            st === 'sent' && left <= 3
              ? `scade ${left <= 0 ? 'oggi' : left === 1 ? 'domani' : `tra ${left} giorni`}`
              : st === 'signed'
              ? `firmato da ${doc.signature!.name}${doc.options.length > 1 ? `, ${doc.options.find((o) => o.id === doc.signature!.optionId)?.title || ''}` : ''}`
              : st === 'sent' && last
                ? `ultima apertura ${ago(last.at)}`
                : st === 'sent' && doc.expiresAt
                  ? `valido fino al ${fmtDate(doc.expiresAt)}`
                  : `modificato ${ago(doc.updatedAt)}`
          return (
            <Link key={doc.id} to={`/app/doc/${doc.id}`} className="list-row doc-row">
              <div className="doc-row-main">
                <div className="list-title ellipsis">
                  {doc.title}
                  {!!doc.categories?.length && (
                    <span className="cat-tags">
                      {doc.categories.map((c) => (
                        <span key={c} className="cat-tag">
                          {c}
                        </span>
                      ))}
                    </span>
                  )}
                </div>
                <div className="muted small ellipsis">
                  {doc.clientName || 'Cliente da indicare'}
                  {doc.kind !== 'preventivo' && `, ${KIND_LABEL[doc.kind].toLowerCase()}`}
                </div>
              </div>
              <div className="doc-row-status">
                <StatusText doc={doc} />
                <div className={`small ellipsis ${st === 'sent' && left <= 3 ? 'warn-text' : 'muted'}`}>{detail}</div>
              </div>
              <div className="doc-row-value">
                {value > 0 && (
                  <>
                    {st !== 'signed' && doc.options.length > 1 && <span className="muted small">da </span>}
                    {eur(value)}
                  </>
                )}
              </div>
            </Link>
          )
        })}
      </div>
    </>
  )
}

function TemplateCard({ t, onPick }: { t: Template; onPick: () => void }) {
  const sample = t.build()
  const totals = sample.options.map(optionTotal).filter(Boolean)
  return (
    <button className="tpl-card" onClick={onPick}>
      <span className="tpl-paper" aria-hidden="true">
        <span className="tpl-paper-title">{sample.title}</span>
        {sample.options.slice(0, 3).map((o) => (
          <span key={o.id} className="tpl-paper-opt">
            <i>{o.label}</i>
            {o.title}
          </span>
        ))}
        {sample.options.length === 0 && sample.sections.slice(0, 3).map((x) => <span key={x.id} className="tpl-paper-sec">{x.title}</span>)}
      </span>
      <span className="tpl-info">
        <b>{t.name}</b>
        <span className="muted small">
          {totals.length
            ? `${sample.options.length} ${sample.options.length === 1 ? 'opzione' : 'opzioni'}, da ${eur(Math.min(...totals))} a ${eur(Math.max(...totals))}`
            : t.id === 'vuoto'
              ? 'Parti da un foglio bianco'
              : `${sample.sections.length} ${sample.sections.length === 1 ? 'sezione' : 'sezioni'}, senza prezzi`}
        </span>
      </span>
    </button>
  )
}

export function Templates() {
  const user = useUser()!
  const d = useDB()
  const nav = useNavigate()
  const [cats, setCats] = useState<string[]>([])
  const [client, setClient] = useState('')
  const [title, setTitle] = useState('')
  const [other, setOther] = useState(false)
  const mine = d.docs.filter((x) => x.ownerId === user.id && x.options.length > 0).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 3)

  const start = (c: DocContent) => {
    const doc = createDoc(user.id, c)
    nav(`/app/doc/${doc.id}`)
  }
  /** Always a blank sheet: the categories only label the quote, they never fill it in. */
  const create = (e: React.FormEvent) => {
    e.preventDefault()
    const who = client.trim()
    start({
      ...blankQuote(),
      categories: cats,
      clientName: who,
      title: title.trim() || (cats.length ? `${cats.join(', ')}${who ? ` per ${who}` : ''}` : who ? `Proposta per ${who}` : 'Nuovo preventivo'),
    })
  }
  const copyOf = (id: string) => {
    const src = d.docs.find((x) => x.id === id)!
    const c: DocContent = {
      title: src.title,
      kind: src.kind,
      categories: src.categories,
      clientName: '',
      clientEmail: '',
      clientPhone: '',
      intro: src.intro,
      sections: structuredClone(src.sections),
      optionsAt: src.optionsAt,
      options: structuredClone(src.options),
      licenses: structuredClone(src.licenses),
      vatRate: src.vatRate,
      style: src.style,
    }
    start(c)
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Nuovo preventivo</h1>
          <p className="muted small">Ogni preventivo parte da un foglio bianco: opzioni, voci e prezzi li scrivi tu per quel cliente.</p>
        </div>
      </div>

      <form className="card new-quote" onSubmit={create}>
        <CategoryPicker value={cats} onChange={setCats} label="Di cosa si tratta?" />
        <label className="field">
          Cliente
          <input className="input" value={client} onChange={(e) => setClient(e.target.value)} placeholder="Es. Hotel Belvedere" autoComplete="off" />
        </label>
        <label className="field">
          Titolo
          <input
            className="input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={cats.length ? `${cats.join(', ')}${client.trim() ? ` per ${client.trim()}` : ''}` : 'Es. Nuovo sito e campagne per l’estate'}
          />
          <span className="hint">Si può cambiare dopo, direttamente sul foglio.</span>
        </label>
        <div className="row">
          <button className="btn btn-primary">Crea il preventivo</button>
        </div>
      </form>

      {mine.length > 0 && (
        <section style={{ marginTop: 30 }}>
          <h2 className="home-h">Oppure riparti da un vostro preventivo</h2>
          <div className="reuse">
            {mine.map((x) => (
              <button key={x.id} className="reuse-row" onClick={() => copyOf(x.id)}>
                <span className="grow" style={{ minWidth: 0 }}>
                  <b className="ellipsis" style={{ display: 'block' }}>{x.title}</b>
                  <span className="muted small">
                    {x.options.length} {x.options.length === 1 ? 'opzione' : 'opzioni'}
                    {x.clientName ? `, per ${x.clientName}` : ''}
                    {x.categories?.length ? `, ${x.categories.join(', ')}` : ''}
                  </span>
                </span>
                <span className="small link-like">Usa come base</span>
              </button>
            ))}
          </div>
          <p className="muted small" style={{ margin: '6px 0 0' }}>Copiamo voci, prezzi e condizioni. Il cliente lo scegli tu.</p>
        </section>
      )}

      <section style={{ marginTop: 24 }}>
        <button className="link-btn" onClick={() => setOther(!other)} aria-expanded={other}>
          {other ? 'Nascondi gli altri documenti' : `Altri documenti: brief, report, verbali, istruzioni (${TEMPLATES.length})`}
        </button>
        {other && (
          <div className="tpl-grid" style={{ marginTop: 12 }}>
            {TEMPLATES.map((t) => (
              <TemplateCard key={t.id} t={t} onPick={() => start(t.build())} />
            ))}
          </div>
        )}
      </section>
    </>
  )
}
