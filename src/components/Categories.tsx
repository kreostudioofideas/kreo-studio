import { useState } from 'react'
import { useDB, useUser } from '../lib/store'

/** The studio's usual kinds of work. Any other label typed once stays in the list. */
export const BASE_CATEGORIES = ['Sito web', 'E-commerce', 'Campagne', 'Marketing', 'Social', 'Gestione', 'SEO', 'Grafica', 'Stampa']

/** Base categories plus every one already used on a document, in that order. */
export function useCategories() {
  const d = useDB()
  const user = useUser()
  const used = d.docs.filter((x) => x.ownerId === user?.id).flatMap((x) => x.categories || [])
  return [...new Set([...BASE_CATEGORIES, ...used])]
}

export function CategoryPicker({ value, onChange, label = 'Categorie' }: { value: string[]; onChange: (v: string[]) => void; label?: string }) {
  const all = useCategories()
  const [adding, setAdding] = useState(false)
  const [text, setText] = useState('')
  const list = [...new Set([...all, ...value])]
  const toggle = (c: string) => onChange(value.includes(c) ? value.filter((x) => x !== c) : [...value, c])
  const add = () => {
    const c = text.trim().replace(/^\w/, (m) => m.toUpperCase())
    if (c && !value.includes(c)) onChange([...value, c])
    setText('')
    setAdding(false)
  }
  return (
    <div className="field">
      <span>{label}</span>
      <div className="chips" role="group" aria-label={label}>
        {list.map((c) => (
          <button key={c} type="button" className={`chip ${value.includes(c) ? 'on' : ''}`} aria-pressed={value.includes(c)} onClick={() => toggle(c)}>
            {c}
          </button>
        ))}
        {adding ? (
          <input
            className="input chip-input"
            autoFocus
            value={text}
            placeholder="Nuova categoria"
            aria-label="Nuova categoria"
            onChange={(e) => setText(e.target.value)}
            onBlur={add}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.preventDefault(), add())
              if (e.key === 'Escape') (setText(''), setAdding(false))
            }}
          />
        ) : (
          <button type="button" className="chip chip-add" onClick={() => setAdding(true)}>
            + Altra
          </button>
        )}
      </div>
    </div>
  )
}
