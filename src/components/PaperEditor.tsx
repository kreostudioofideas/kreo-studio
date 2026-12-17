import { useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { blocks, Brand, Facts, pad } from './DocView'
import { toast } from './ui'
import { Pic, storeImage } from '../lib/images'
import { optionTotal, uid } from '../lib/store'
import { KIND_LABEL } from '../lib/templates'
import type { Doc, Option, Section, User } from '../lib/types'
import { eur } from '../lib/util'

/**
 * The quote is edited where it will be read: directly on the sheet of paper.
 * Every field is a borderless input that inherits the chosen document style.
 *
 * Undo: the first change after focusing a field takes a snapshot, so
 * "Annulla" goes back one field edit, not one keystroke.
 */
type Setter = (fn: (x: Doc) => void, snapshot?: boolean) => void

function focusLater(key: string) {
  const find = () => document.querySelector(`[data-focus="${key}"]`) as HTMLInputElement | null
  const go = (el: HTMLInputElement) => {
    el.focus()
    if (el.type === 'number') el.select()
  }
  const now = find()
  if (now) go(now)
  else requestAnimationFrame(() => {
    const later = find()
    if (later) go(later)
  })
}

function useSnapshotOnce() {
  const armed = useRef(false)
  return {
    onFocus: () => (armed.current = true),
    take: () => {
      const t = armed.current
      armed.current = false
      return t
    },
  }
}

function AutoText({
  value,
  onChange,
  placeholder,
  className = '',
  focusKey,
  onKeyDown,
  set,
}: {
  value: string
  onChange: (v: string, x: Doc) => void
  placeholder?: string
  className?: string
  focusKey?: string
  onKeyDown?: (e: KeyboardEvent<HTMLTextAreaElement>) => void
  set: Setter
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const snap = useSnapshotOnce()
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = '0px'
    el.style.height = `${el.scrollHeight}px`
  }, [value])
  return (
    <textarea
      ref={ref}
      rows={1}
      className={`ed ${className}`}
      value={value}
      placeholder={placeholder}
      data-focus={focusKey}
      onFocus={snap.onFocus}
      onKeyDown={onKeyDown}
      onChange={(e) => {
        const v = e.target.value
        set((x) => onChange(v, x), snap.take())
      }}
    />
  )
}

function NumField({ value, onChange, set, focusKey, onKeyDown, label }: { value: number; onChange: (v: number, x: Doc) => void; set: Setter; focusKey?: string; onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void; label: string }) {
  const snap = useSnapshotOnce()
  return (
    <input
      className="ed num"
      type="number"
      step="any"
      min={0}
      aria-label={label}
      value={value === 0 ? '' : value}
      placeholder="0"
      data-focus={focusKey}
      onFocus={snap.onFocus}
      onKeyDown={onKeyDown}
      onChange={(e) => {
        const v = Number(e.target.value) || 0
        set((x) => onChange(v, x), snap.take())
      }}
    />
  )
}

const nextLabel = (opts: Option[]) => String.fromCharCode(65 + opts.length)
const relabel = (opts: Option[]) => opts.forEach((o, i) => /^[A-Z]$/.test(o.label) && (o.label = String.fromCharCode(65 + i)))

/** Pick one or more photos; each is shrunk and stored before `done` runs. */
function PhotoPicker({ multiple, label, className = 'add-link', onPicked }: { multiple?: boolean; label: string; className?: string; onPicked: (srcs: string[]) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <button type="button" className={`${className} no-print`} onClick={() => ref.current?.click()}>
        {label}
      </button>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        multiple={multiple}
        hidden
        onChange={async (e) => {
          const files = [...(e.target.files || [])].filter((f) => f.type.startsWith('image/'))
          e.target.value = ''
          if (!files.length) return
          try {
            onPicked(await Promise.all(files.map((f) => storeImage(f))))
          } catch {
            toast('Non riesco a leggere questa immagine: prova con un JPG o un PNG')
          }
        }}
      />
    </>
  )
}

function Tools({ children }: { children: ReactNode }) {
  return <div className="block-tools no-print">{children}</div>
}

export default function PaperEditor({ doc, owner, set }: { doc: Doc; owner: User; set: Setter }) {
  const style = { '--brand': owner.color } as CSSProperties
  const opt = (x: Doc, id: string) => x.options.find((o) => o.id === id)!
  const sec = (x: Doc, id: string) => x.sections.find((s) => s.id === id)!
  const at = Math.max(0, Math.min(doc.optionsAt ?? 0, doc.sections.length))

  const addItem = (oid: string) => {
    const nid = uid()
    set((x) => opt(x, oid).items.push({ id: nid, description: '', qty: 1, price: 0 }), true)
    focusLater(`item-${nid}`)
  }

  /** Moves block `i` (in reading order, options included) up by one. */
  const moveUp = (b: ReturnType<typeof blocks>[number]) =>
    set((x) => {
      const cur = Math.max(0, Math.min(x.optionsAt ?? 0, x.sections.length))
      if (b.type === 'options') x.optionsAt = Math.max(0, cur - 1)
      else {
        const i = x.sections.findIndex((s) => s.id === b.s.id)
        if (i === cur) x.optionsAt = cur + 1 // section jumps above the options
        else if (i > 0) [x.sections[i - 1], x.sections[i]] = [x.sections[i], x.sections[i - 1]]
      }
    }, true)

  const addSection = (kind: Section['kind']) => {
    const nid = uid()
    set((x) => {
      const s: Section = { id: nid, title: '', body: '', kind }
      if (kind === 'gallery') s.pictures = []
      if (kind === 'steps') s.steps = [{ id: uid(), when: '', title: '', note: '' }]
      x.sections.push(s)
    }, true)
    focusLater(`sec-${nid}`)
  }

  let n = 0
  const list = blocks(doc)

  return (
    <article className={`doc paper-edit s-${doc.style} ${doc.cover ? 'has-cover' : ''}`} style={style}>
      <header className="doc-cover">
        {doc.cover && <Pic src={doc.cover} className="cover-img" />}
        <div className="cover-top">
          <Brand owner={owner} />
          <div className="row" style={{ gap: 8 }}>
            <div className="cover-tools no-print">
              <PhotoPicker label={doc.cover ? 'Cambia foto' : 'Aggiungi una foto di copertina'} className="cover-btn" onPicked={([src]) => set((x) => (x.cover = src), true)} />
              {doc.cover && (
                <button type="button" className="cover-btn" onClick={() => set((x) => delete x.cover, true)}>
                  Togli
                </button>
              )}
            </div>
            <span className="cover-kind">{KIND_LABEL[doc.kind]}</span>
          </div>
        </div>
        <div className="cover-body">
          <h1>
            <AutoText value={doc.title} placeholder="Titolo del documento" set={set} onChange={(v, x) => (x.title = v)} />
          </h1>
          <div className="cover-for row" style={{ gap: 4 }}>
            <span>Per</span>
            <input
              className="ed client"
              value={doc.clientName}
              placeholder="Nome del cliente"
              aria-label="Nome del cliente"
              size={Math.max((doc.clientName || 'Nome del cliente').length + 1, 4)}
              onChange={(e) => {
                const v = e.target.value
                set((x) => (x.clientName = v))
              }}
            />
          </div>
        </div>
      </header>

      <Facts c={doc} />
      <div className="doc-meta">
        <span>
          Da <b>{owner.brandName}</b>
        </span>
        <span>{owner.email}</span>
        {owner.vat && <span>P.IVA {owner.vat}</span>}
      </div>

      <div className="doc-intro">
        <AutoText
          value={doc.intro}
          placeholder="Due righe di introduzione per il cliente: cosa trova in questo documento e cosa deve fare."
          set={set}
          onChange={(v, x) => (x.intro = v)}
        />
      </div>

      {list.map((b, bi) => {
        const up = (
          <button type="button" disabled={bi === 0} onClick={() => moveUp(b)}>
            Su
          </button>
        )
        if (b.type === 'options')
          return (
            <section key="options" className="dsec wide edit-block">
              <Tools>{up}</Tools>
              <div className="dsec-h">
                <span className="dsec-n">{pad(++n)}</span>
                <h2>{doc.options.length > 1 ? 'Le opzioni' : 'Il prezzo'}</h2>
              </div>
              <div className="dsec-b">
                {doc.options.map((o, oi) => {
                  const tot = optionTotal(o)
                  const vat = (tot * doc.vatRate) / 100
                  return (
                    <div key={o.id} className="opt edit-block">
                      <Tools>
                        <button type="button" title="Sposta su" disabled={oi === 0} onClick={() => set((x) => {
                          ;[x.options[oi - 1], x.options[oi]] = [x.options[oi], x.options[oi - 1]]
                          relabel(x.options)
                        }, true)}>
                          Su
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            set((x) => {
                              const c: Option = { ...structuredClone(o), id: uid(), label: nextLabel(x.options), title: `${o.title} (copia)` }
                              c.items.forEach((i) => (i.id = uid()))
                              x.options.splice(oi + 1, 0, c)
                              relabel(x.options)
                            }, true)
                          }
                        >
                          Duplica
                        </button>
                        <button
                          type="button"
                          className="danger"
                          onClick={() =>
                            set((x) => {
                              x.options = x.options.filter((y) => y.id !== o.id)
                              relabel(x.options)
                            }, true)
                          }
                        >
                          Elimina
                        </button>
                      </Tools>
                      <div className="row" style={{ alignItems: 'flex-start', marginBottom: 8 }}>
                        <span className="opt-label">{o.label}</span>
                        <div className="grow">
                          <AutoText className="opt-title" value={o.title} placeholder="Nome dell’opzione" set={set} onChange={(v, x) => (opt(x, o.id).title = v)} />
                          <AutoText className="muted small" value={o.description} placeholder="Descrizione breve (facoltativa)" set={set} onChange={(v, x) => (opt(x, o.id).description = v)} />
                        </div>
                      </div>
                      <table>
                        <thead>
                          <tr className="muted small">
                            <th>Voce</th>
                            <th className="num" style={{ width: 70 }}>Q.tà</th>
                            <th className="num" style={{ width: 110 }}>Prezzo</th>
                            <th className="num" style={{ width: 110 }}>Totale</th>
                            <th style={{ width: 28 }} className="no-print" />
                          </tr>
                        </thead>
                        <tbody>
                          {o.items.map((i, ii) => {
                            const item = (x: Doc) => opt(x, o.id).items.find((y) => y.id === i.id)!
                            const isLast = ii === o.items.length - 1
                            return (
                              <tr key={i.id} className="item-row">
                                <td>
                                  <AutoText value={i.description} placeholder="Descrivi la voce" focusKey={`item-${i.id}`} set={set} onChange={(v, x) => (item(x).description = v)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' && !e.shiftKey) {
                                        e.preventDefault()
                                        focusLater(`qty-${i.id}`)
                                      }
                                    }}
                                  />
                                  <AutoText className="item-note" value={i.note || ''} placeholder="Dettagli (facoltativi)" set={set} onChange={(v, x) => (item(x).note = v)} />
                                </td>
                                <td className="num" data-label="Q.tà">
                                  <NumField label="Quantità" value={i.qty} focusKey={`qty-${i.id}`} set={set} onChange={(v, x) => (item(x).qty = v)}
                                    onKeyDown={(e) => {
                                      if (e.key !== 'Enter') return
                                      e.preventDefault()
                                      focusLater(`price-${i.id}`)
                                    }}
                                  />
                                </td>
                                <td className="num" data-label="Prezzo">
                                  <NumField label="Prezzo" value={i.price} focusKey={`price-${i.id}`} set={set} onChange={(v, x) => (item(x).price = v)}
                                    onKeyDown={(e) => {
                                      if (e.key !== 'Enter') return
                                      e.preventDefault()
                                      if (isLast) addItem(o.id)
                                      else focusLater(`item-${o.items[ii + 1].id}`)
                                    }}
                                  />
                                </td>
                                <td className="num" data-label="Totale">{eur(i.qty * i.price)}</td>
                                <td className="no-print">
                                  <button type="button" className="row-x" aria-label="Elimina voce" onClick={() => set((x) => (opt(x, o.id).items = opt(x, o.id).items.filter((y) => y.id !== i.id)), true)}>
                                    ×
                                  </button>
                                </td>
                              </tr>
                            )
                          })}
                          <tr className="no-print">
                            <td colSpan={5} style={{ borderBottom: 0 }}>
                              <button type="button" className="add-link" onClick={() => addItem(o.id)}>
                                + Aggiungi voce
                              </button>
                            </td>
                          </tr>
                          <tr className="sub">
                            <td colSpan={3} className="num muted">Imponibile</td>
                            <td className="num">{eur(tot)}</td>
                            <td />
                          </tr>
                          {doc.vatRate > 0 && (
                            <tr className="sub">
                              <td colSpan={3} className="num muted">IVA {doc.vatRate}%</td>
                              <td className="num">{eur(vat)}</td>
                              <td />
                            </tr>
                          )}
                          <tr>
                            <td colSpan={3} className="num total">Totale</td>
                            <td className="num total">{eur(tot + vat)}</td>
                            <td />
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  )
                })}
                <button
                  type="button"
                  className="add-block no-print"
                  onClick={() => {
                    const nid = uid()
                    const iid = uid()
                    set((x) => x.options.push({ id: nid, label: nextLabel(x.options), title: '', description: '', items: [{ id: iid, description: '', qty: 1, price: 0 }] }), true)
                    focusLater(`item-${iid}`)
                  }}
                >
                  + Aggiungi {doc.options.length === 0 ? 'un’opzione con prezzi' : `l’opzione ${nextLabel(doc.options)}`}
                </button>
              </div>
            </section>
          )

        const s = b.s
        const kind = s.kind || 'text'
        return (
          <section key={s.id} className={`dsec edit-block k-${kind}`}>
            <Tools>
              {up}
              <button type="button" className="danger" onClick={() => set((x) => (x.sections = x.sections.filter((y) => y.id !== s.id), x.sections.length < at && (x.optionsAt = x.sections.length)), true)}>
                Elimina
              </button>
            </Tools>
            <div className="dsec-h">
              <span className="dsec-n">{pad(++n)}</span>
              <h2>
                <AutoText
                  value={s.title}
                  placeholder={kind === 'gallery' ? 'Es. Reference' : kind === 'steps' ? 'Es. Le riprese' : 'Titolo della sezione'}
                  focusKey={`sec-${s.id}`}
                  set={set}
                  onChange={(v, x) => (sec(x, s.id).title = v)}
                />
              </h2>
            </div>
            <div className="dsec-b">
              {kind === 'gallery' ? (
                <GalleryEdit s={s} set={set} sec={sec} />
              ) : kind === 'steps' ? (
                <StepsEdit s={s} set={set} sec={sec} />
              ) : (
                <div className="sec-body">
                  <AutoText value={s.body} placeholder="Scrivi qui il testo della sezione" set={set} onChange={(v, x) => (sec(x, s.id).body = v)} />
                </div>
              )}
            </div>
          </section>
        )
      })}

      <div className="add-row no-print">
        <span>Aggiungi una sezione</span>
        <button type="button" className="add-block" onClick={() => addSection('text')}>
          Testo
          <small>Tempi, condizioni, cosa è escluso</small>
        </button>
        <button type="button" className="add-block" onClick={() => addSection('gallery')}>
          Immagini
          <small>Reference, lavori fatti, sopralluogo</small>
        </button>
        <button type="button" className="add-block" onClick={() => addSection('steps')}>
          Programma
          <small>Giornate, fasi, scadenze</small>
        </button>
      </div>

      <section className="dsec edit-block">
        <div className="dsec-h">
          <span className="dsec-n">{pad(++n)}</span>
          <h2>Licenza d’uso</h2>
        </div>
        <div className="dsec-b">
          <p className="muted small no-print" style={{ marginTop: 0 }}>
            Il cliente ne sceglie una al momento della firma. Lascia vuoto se non servono.
          </p>
          <ul className="sec-body lic-list">
            {doc.licenses.map((l, li) => (
              <li key={li}>
                <AutoText value={l} placeholder="Es. solo web e social" focusKey={`lic-${li}`} set={set} onChange={(v, x) => (x.licenses[li] = v)} />
                <button type="button" className="row-x no-print" aria-label="Elimina licenza" onClick={() => set((x) => x.licenses.splice(li, 1), true)}>
                  ×
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="add-link no-print"
            onClick={() => {
              const len = doc.licenses.length
              set((x) => x.licenses.push(''), true)
              focusLater(`lic-${len}`)
            }}
          >
            + Aggiungi licenza
          </button>
        </div>
      </section>
    </article>
  )
}

type SecFn = (x: Doc, id: string) => Section

function GalleryEdit({ s, set, sec }: { s: Section; set: Setter; sec: SecFn }) {
  const pics = s.pictures || []
  return (
    <div>
      {pics.length > 0 && (
        <div className={`gallery g${Math.min(pics.length, 5)}`}>
          {pics.map((p) => (
            <figure key={p.id} className="pic-edit">
              <Pic src={p.src} alt={p.caption} />
              <button type="button" className="pic-x no-print" aria-label="Togli immagine" onClick={() => set((x) => (sec(x, s.id).pictures = sec(x, s.id).pictures!.filter((y) => y.id !== p.id)), true)}>
                ×
              </button>
              <figcaption>
                <AutoText value={p.caption} placeholder="Didascalia" set={set} onChange={(v, x) => (sec(x, s.id).pictures!.find((y) => y.id === p.id)!.caption = v)} />
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      <PhotoPicker
        multiple
        className={pics.length ? 'add-link' : 'add-block'}
        label={pics.length ? '+ Aggiungi immagini' : 'Scegli le immagini dal computer o dal telefono'}
        onPicked={(srcs) => set((x) => (sec(x, s.id).pictures = [...(sec(x, s.id).pictures || []), ...srcs.map((src) => ({ id: uid(), src, caption: '' }))]), true)}
      />
    </div>
  )
}

function StepsEdit({ s, set, sec }: { s: Section; set: Setter; sec: SecFn }) {
  const step = (x: Doc, id: string) => sec(x, s.id).steps!.find((y) => y.id === id)!
  return (
    <div>
      <ol className="doc-steps">
        {(s.steps || []).map((st) => (
          <li key={st.id} className="step-edit">
            <span className="when">
              <AutoText value={st.when} placeholder="Quando" focusKey={`step-${st.id}`} set={set} onChange={(v, x) => (step(x, st.id).when = v)} />
            </span>
            <div>
              <AutoText className="step-title" value={st.title} placeholder="Cosa succede" set={set} onChange={(v, x) => (step(x, st.id).title = v)} />
              <AutoText className="small" value={st.note} placeholder="Dettagli (facoltativi)" set={set} onChange={(v, x) => (step(x, st.id).note = v)} />
            </div>
            <button type="button" className="row-x no-print" aria-label="Togli passaggio" onClick={() => set((x) => (sec(x, s.id).steps = sec(x, s.id).steps!.filter((y) => y.id !== st.id)), true)}>
              ×
            </button>
          </li>
        ))}
      </ol>
      <button
        type="button"
        className="add-link no-print"
        onClick={() => {
          const nid = uid()
          set((x) => (sec(x, s.id).steps = [...(sec(x, s.id).steps || []), { id: nid, when: '', title: '', note: '' }]), true)
          focusLater(`step-${nid}`)
        }}
      >
        + Aggiungi un passaggio
      </button>
    </div>
  )
}
