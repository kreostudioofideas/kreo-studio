/**
 * Local "AI" for the prototype: rule-based editing of a quote the studio has
 * written ("abbassa la B del 10%"). It never writes a quote from a preset.
 * Swap applyChat with a call to a real model when the backend exists.
 */
import { opt, sec } from './templates'
import { uid } from './store'
import type { DocContent, Option } from './types'
import { eur } from './util'

export interface Change {
  where: string
  before: string
  after: string
}
export interface ChatResult {
  content: DocContent
  changes: Change[]
  reply: string
}

const findOption = (c: DocContent, label: string) =>
  c.options.find((o) => o.label.toLowerCase() === label.toLowerCase() || o.title.toLowerCase() === label.toLowerCase())

export function applyChat(input: DocContent, msg: string): ChatResult {
  const c: DocContent = structuredClone(input)
  const changes: Change[] = []
  const text = msg.trim()
  let m: RegExpMatchArray | null

  const optRe = String.raw`(?:opzione|l['’]opzione|option)\s+([a-z]\w*)`
  const pct = String.raw`(?:del|di|of|by)?\s*(\d+(?:[.,]\d+)?)\s*%`

  const priceChange = (o: Option, factor: number) => {
    for (const i of o.items) {
      const before = i.price
      i.price = Math.round(i.price * factor * 100) / 100
      changes.push({ where: `${o.label} · ${i.description}`, before: eur(before), after: eur(i.price) })
    }
  }

  if ((m = text.match(new RegExp(String.raw`(?:abbassa|riduci|sconta|lower|reduce)\s+${optRe}\s+${pct}`, 'i')))) {
    const o = findOption(c, m[1])
    if (!o) return { content: input, changes, reply: `Non trovo l’opzione ${m[1]}.` }
    priceChange(o, 1 - Number(m[2].replace(',', '.')) / 100)
    return { content: c, changes, reply: `Ho abbassato l’opzione ${o.label} del ${m[2]}%.` }
  }
  if ((m = text.match(new RegExp(String.raw`(?:aumenta|alza|raise|increase)\s+${optRe}\s+${pct}`, 'i')))) {
    const o = findOption(c, m[1])
    if (!o) return { content: input, changes, reply: `Non trovo l’opzione ${m[1]}.` }
    priceChange(o, 1 + Number(m[2].replace(',', '.')) / 100)
    return { content: c, changes, reply: `Ho aumentato l’opzione ${o.label} del ${m[2]}%.` }
  }
  if ((m = text.match(new RegExp(String.raw`(?:sconto|abbassa tutto|riduci tutto)\s+${pct}`, 'i')))) {
    const f = 1 - Number(m[1].replace(',', '.')) / 100
    c.options.forEach((o) => priceChange(o, f))
    return { content: c, changes, reply: `Sconto del ${m[1]}% applicato a tutte le opzioni.` }
  }
  if ((m = text.match(new RegExp(String.raw`aggiungi\s+(.+?)\s+(?:a|all['’]|in)\s*${optRe}\s+(?:a|da|per)\s+(\d+(?:[.,]\d+)?)\s*(?:€|euro)?`, 'i')))) {
    const o = findOption(c, m[2])
    if (!o) return { content: input, changes, reply: `Non trovo l’opzione ${m[2]}.` }
    const price = Number(m[3].replace(',', '.'))
    o.items.push({ id: uid(), description: m[1], qty: 1, price })
    changes.push({ where: `${o.label} · nuova voce`, before: '—', after: `${m[1]} · ${eur(price)}` })
    return { content: c, changes, reply: `Aggiunta «${m[1]}» all’opzione ${o.label}.` }
  }
  if ((m = text.match(/(?:rimuovi|togli|elimina)\s+(?:la voce\s+)?(.+)/i))) {
    const needle = m[1].toLowerCase()
    for (const o of c.options) {
      const keep = o.items.filter((i) => !i.description.toLowerCase().includes(needle))
      o.items
        .filter((i) => !keep.includes(i))
        .forEach((i) => changes.push({ where: `${o.label} · ${i.description}`, before: eur(i.qty * i.price), after: 'rimossa' }))
      o.items = keep
    }
    return { content: c, changes, reply: changes.length ? `Rimosse ${changes.length} voci.` : `Nessuna voce contiene «${m[1]}».` }
  }
  if ((m = text.match(/(?:cambia|rinomina)\s+(?:il\s+)?titolo\s+(?:in|a)\s+(.+)/i))) {
    changes.push({ where: 'Titolo', before: c.title, after: m[1] })
    c.title = m[1]
    return { content: c, changes, reply: 'Titolo aggiornato.' }
  }
  if ((m = text.match(/scad\w*\s+(?:tra|fra|in)\s+(\d+)\s+giorni/i))) {
    const d = new Date(Date.now() + Number(m[1]) * 864e5).toISOString()
    changes.push({ where: 'Scadenza offerta', before: c.expiresAt ? new Date(c.expiresAt).toLocaleDateString('it-IT') : '—', after: new Date(d).toLocaleDateString('it-IT') })
    c.expiresAt = d
    return { content: c, changes, reply: `L’offerta scade tra ${m[1]} giorni.` }
  }
  if ((m = text.match(/(?:aggiungi|crea)\s+(?:un['’]?\s*)?(?:nuova\s+)?opzione\s+(.+?)(?:\s+(?:a|da)\s+(\d+)\s*(?:€|euro)?)?$/i))) {
    const label = String.fromCharCode(65 + c.options.length)
    const o = opt(label, m[1], '', [[m[1], 1, Number(m[2] || 0)]])
    c.options.push(o)
    changes.push({ where: `Opzione ${label}`, before: '—', after: `${m[1]} · ${eur(Number(m[2] || 0))}` })
    return { content: c, changes, reply: `Aggiunta l’opzione ${label}.` }
  }
  if ((m = text.match(/(?:aggiungi)\s+(?:una\s+)?sezione\s+(.+?)(?::\s*(.+))?$/i))) {
    c.sections.push(sec(m[1], m[2] || ''))
    changes.push({ where: 'Sezioni', before: '—', after: m[1] })
    return { content: c, changes, reply: `Aggiunta la sezione «${m[1]}».` }
  }
  if ((m = text.match(/iva\s+(?:al\s+)?(\d+)\s*%?/i))) {
    changes.push({ where: 'IVA', before: `${c.vatRate}%`, after: `${m[1]}%` })
    c.vatRate = Number(m[1])
    return { content: c, changes, reply: `IVA impostata al ${m[1]}%.` }
  }
  return {
    content: input,
    changes,
    reply:
      'Nel prototipo capisco richieste come: «abbassa opzione B del 10%», «aggiungi drone a opzione A a 250€», «rimuovi musica», «cambia titolo in …», «scade tra 15 giorni», «sconto 5%», «iva 0», «aggiungi opzione Premium a 3000».',
  }
}
