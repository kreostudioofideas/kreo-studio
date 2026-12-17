import type { CSSProperties, ReactNode } from 'react'
import { Pic } from '../lib/images'
import { optionTotal } from '../lib/store'
import { KIND_LABEL } from '../lib/templates'
import type { DocContent, Option, Section, User } from '../lib/types'
import { eur, fmtDate } from '../lib/util'

interface Props {
  content: DocContent
  owner?: User
  selected?: string
  onSelect?: (id: string) => void
  signedLabel?: string
  signer?: { name: string; caption: string }
}

/** Whole euros without decimals, cents only when there are some. */
export const money = (n: number) =>
  `${new Intl.NumberFormat('it-IT', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2, useGrouping: 'always' } as unknown as Intl.NumberFormatOptions).format(n || 0)} €`

export const pad = (n: number) => String(n).padStart(2, '0')

/** Sections in reading order, with the options block placed at `optionsAt`. */
export function blocks<T extends { sections: Section[]; options: Option[]; optionsAt?: number }>(c: T) {
  const at = Math.max(0, Math.min(c.optionsAt ?? 0, c.sections.length))
  const list: ({ type: 'section'; s: Section; i: number } | { type: 'options' })[] = c.sections.map((s, i) => ({ type: 'section' as const, s, i }))
  list.splice(at, 0, { type: 'options' })
  return list
}

const hasContent = (s: Section) =>
  s.kind === 'gallery' ? (s.pictures?.length ?? 0) > 0 : s.kind === 'steps' ? (s.steps ?? []).some((x) => x.title.trim() || x.when.trim()) : !!s.body.trim()

export function Facts({ c }: { c: DocContent }) {
  const totals = c.options.map(optionTotal)
  if (!totals.length && !c.expiresAt) return null
  const low = Math.min(...totals)
  return (
    <div className="doc-facts">
      {totals.length > 0 && (
        <div>
          <span>{totals.length > 1 ? `${totals.length} opzioni` : 'Prezzo'}</span>
          <b>{totals.length > 1 ? `da ${money(low)}` : money(low)}</b>
          <small>{c.vatRate > 0 ? `+ IVA ${c.vatRate}%` : 'IVA non applicata'}</small>
        </div>
      )}
      {c.expiresAt && (
        <div>
          <span>Valido fino al</span>
          <b>{fmtDate(c.expiresAt)}</b>
          <small>Scadenza dell’offerta</small>
        </div>
      )}
      {totals.length > 0 && (
        <div>
          <span>Accettazione</span>
          <b>Firma online</b>
          <small>Con un codice via email</small>
        </div>
      )}
    </div>
  )
}

export function Brand({ owner }: { owner?: User }) {
  return owner?.logo ? <img className="doc-logo" src={owner.logo} alt={owner.brandName} /> : <span className="brand-name">{owner?.brandName || 'Il tuo studio'}</span>
}

export function DocSection({ n, title, wide, children }: { n: number; title: ReactNode; wide?: boolean; children: ReactNode }) {
  return (
    <section className={`dsec ${wide ? 'wide' : ''}`}>
      <div className="dsec-h">
        <span className="dsec-n">{pad(n)}</span>
        <h2>{title}</h2>
      </div>
      <div className="dsec-b">{children}</div>
    </section>
  )
}

export function Gallery({ pictures }: { pictures: { id: string; src: string; caption: string }[] }) {
  return (
    <div className={`gallery g${Math.min(pictures.length, 5)}`}>
      {pictures.map((p) => (
        <figure key={p.id}>
          <Pic src={p.src} alt={p.caption} />
          {p.caption && <figcaption>{p.caption}</figcaption>}
        </figure>
      ))}
    </div>
  )
}

export default function DocView({ content: c, owner, selected, onSelect, signedLabel, signer }: Props) {
  const style = { '--brand': owner?.color || '#111111' } as CSSProperties
  let n = 0
  return (
    <article className={`doc s-${c.style} ${c.cover ? 'has-cover' : ''}`} style={style}>
      <header className="doc-cover">
        {c.cover && <Pic src={c.cover} className="cover-img" />}
        <div className="cover-top">
          <Brand owner={owner} />
          <span className="cover-kind">{KIND_LABEL[c.kind]}</span>
        </div>
        <div className="cover-body">
          <h1>{c.title || 'Senza titolo'}</h1>
          {c.clientName && <div className="cover-for">Per {c.clientName}</div>}
          {signedLabel && <span className="cover-signed">{signedLabel}</span>}
        </div>
      </header>

      <Facts c={c} />
      <div className="doc-meta">
        {owner?.brandName && (
          <span>
            Da <b>{owner.brandName}</b>
          </span>
        )}
        {owner?.email && <span>{owner.email}</span>}
        {owner?.vat && <span>P.IVA {owner.vat}</span>}
      </div>

      {c.intro && <p className="doc-intro">{c.intro}</p>}

      {blocks(c).map((b) => {
        if (b.type === 'options') {
          if (!c.options.length) return null
          return (
            <DocSection key="options" n={++n} title={c.options.length > 1 ? (onSelect ? 'Scegli un’opzione' : 'Le opzioni') : 'Il prezzo'} wide>
              <Options c={c} selected={selected} onSelect={onSelect} />
            </DocSection>
          )
        }
        const s = b.s
        if (!hasContent(s)) return null
        return (
          <DocSection key={s.id} n={++n} title={s.title}>
            {s.kind === 'gallery' ? (
              <Gallery pictures={s.pictures!} />
            ) : s.kind === 'steps' ? (
              <ol className="doc-steps">
                {s.steps!.map((st) => (
                  <li key={st.id}>
                    <span className="when">{st.when}</span>
                    <div>
                      <b>{st.title}</b>
                      {st.note && <span>{st.note}</span>}
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="sec-body">{s.body}</div>
            )}
          </DocSection>
        )
      })}

      {c.licenses.filter(Boolean).length > 0 && (
        <DocSection n={++n} title="Licenza d’uso">
          <ul className="doc-lic">
            {c.licenses.filter(Boolean).map((l, i) => (
              <li key={l}>
                <span className="opt-label">{String.fromCharCode(65 + i)}</span>
                <span>{l.replace(/^[A-Z]\s*[–—-]\s*/, '')}</span>
              </li>
            ))}
          </ul>
          {onSelect && <p className="muted small">La scegli al momento della firma.</p>}
        </DocSection>
      )}

      {signer && (
        <section className="signature">
          <div className="hand">{signer.name}</div>
          <div className="cap">{signer.caption}</div>
        </section>
      )}
    </article>
  )
}

function Options({ c, selected, onSelect }: { c: DocContent; selected?: string; onSelect?: (id: string) => void }) {
  return (
    <div className={`opts n${Math.min(c.options.length, 3)}`}>
      {c.options.map((o, i) => {
        const tot = optionTotal(o)
        const vat = (tot * c.vatRate) / 100
        const on = selected === o.id
        return (
          <div key={o.id} className={`opt ${onSelect ? 'selectable' : ''} ${on ? 'selected' : ''}`} onClick={() => onSelect?.(o.id)}>
            <div className="opt-top">
              <span className="opt-label">{o.label}</span>
              {c.options.length > 1 && (
                <span className="opt-of">
                  {i + 1} di {c.options.length}
                </span>
              )}
              {!onSelect && on && <span className="opt-chosen">Scelta dal cliente</span>}
            </div>
            <h3>{o.title}</h3>
            {o.description && <p className="opt-desc">{o.description}</p>}
            <div className="opt-price">
              {money(tot)}
              {c.vatRate > 0 && <small>+ IVA {c.vatRate}%</small>}
            </div>
            <ul className="opt-items">
              {o.items
                .filter((it) => it.description.trim() || it.price)
                .map((it) => (
                  <li key={it.id}>
                    <div>
                      <span>{it.description}</span>
                      {it.qty !== 1 && (
                        <small>
                          {it.qty} × {money(it.price)}
                        </small>
                      )}
                      {it.note && <small>{it.note}</small>}
                    </div>
                    <b>{money(it.qty * it.price)}</b>
                  </li>
                ))}
            </ul>
            <div className="opt-total">
              <span>{c.vatRate > 0 ? 'Totale con IVA' : 'Totale'}</span>
              <b>{eur(tot + vat)}</b>
            </div>
            {onSelect && (
              <button
                type="button"
                className={`pick ${on ? 'on' : ''}`}
                aria-pressed={on}
                onClick={(e) => {
                  e.stopPropagation()
                  onSelect(o.id)
                }}
              >
                {on ? 'Scelta' : `Scegli la ${o.label}`}
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}
