import { uid } from './store'
import type { DocContent, DocKind, Option, Section } from './types'

export const STYLES = [
  { id: 'classico', name: 'Classico', free: true },
  { id: 'moderno', name: 'Moderno', free: true },
  { id: 'minimal', name: 'Minimal', free: true },
  { id: 'elegante', name: 'Elegante', free: true },
  { id: 'audace', name: 'Audace', free: false },
  { id: 'editoriale', name: 'Editoriale', free: false },
  { id: 'tech', name: 'Tech', free: false },
  { id: 'caldo', name: 'Caldo', free: false },
]

export const KIND_LABEL: Record<DocKind, string> = {
  preventivo: 'Preventivo',
  proposta: 'Proposta',
  report: 'Report',
  brief: 'Brief',
  verbale: 'Verbale',
  istruzioni: 'Istruzioni',
}

type Row = [string, number, number] // description, qty, price
export const opt = (label: string, title: string, description: string, rows: Row[]): Option => ({
  id: uid(),
  label,
  title,
  description,
  items: rows.map(([d, q, p]) => ({ id: uid(), description: d, qty: q, price: p })),
})
export const sec = (title: string, body: string): Section => ({ id: uid(), title, body })
/** An empty picture gallery: hidden from the client until photos are added. */
export const gallery = (title: string): Section => ({ id: uid(), title, body: '', kind: 'gallery', pictures: [] })
export const steps = (title: string, rows: [string, string, string][]): Section => ({
  id: uid(),
  title,
  body: '',
  kind: 'steps',
  steps: rows.map(([when, t, note]) => ({ id: uid(), when, title: t, note })),
})

export interface Template {
  id: string
  name: string
  kind: DocKind
  build: () => DocContent
}

const base = (p: Partial<DocContent> & { title: string; kind: DocKind }): DocContent => ({
  clientName: '',
  clientEmail: '',
  clientPhone: '',
  intro: '',
  sections: [],
  options: [],
  licenses: [],
  vatRate: 22,
  style: 'classico',
  ...p,
})

/**
 * A blank quote with the full editorial layout: project text, a picture
 * gallery, the options, a schedule and the terms. Nothing is pre-filled
 * except the terms; empty parts stay hidden from the client.
 */
export const blankQuote = (): DocContent =>
  base({
    title: 'Nuovo preventivo',
    kind: 'preventivo',
    sections: [sec('Il progetto', ''), gallery('Lavori e riferimenti'), steps('Come lavoriamo', []), terms()],
    optionsAt: 2,
    options: [opt('A', '', '', [['', 1, 0]])],
  })

const terms = () => sec(
  'Condizioni',
  'Acconto del 30% alla firma, saldo alla consegna. Il preventivo è valido 30 giorni. Due giri di revisione inclusi; revisioni extra a 60 €/ora.',
)

export const TEMPLATES: Template[] = [
  {
    id: 'report-mensile',
    name: 'Report mensile',
    kind: 'report',
    build: () =>
      base({
        title: 'Report mensile attività',
        kind: 'report',
        intro: 'Riepilogo delle attività svolte nel mese e prossimi passi.',
        sections: [
          sec('Attività svolte', '• 12 post pubblicati\n• 2 campagne attive\n• Nuova landing page online'),
          sec('Risultati', 'Copertura +18% rispetto al mese precedente. 46 nuovi contatti.'),
          sec('Prossimi passi', 'Test di nuove creatività e ottimizzazione del budget.'),
        ],
      }),
  },
  {
    id: 'brief',
    name: 'Brief di progetto',
    kind: 'brief',
    build: () =>
      base({
        title: 'Brief di progetto',
        kind: 'brief',
        intro: 'Compila e conferma il brief: sarà il riferimento per tutto il progetto.',
        sections: [
          sec('Contesto', 'Chi siete, cosa fate, a chi vi rivolgete.'),
          sec('Obiettivo', 'Che cosa deve ottenere il progetto.'),
          sec('Pubblico', 'Le persone che vogliamo raggiungere.'),
          sec('Riferimenti', 'Link e esempi che vi piacciono.'),
          sec('Scadenze', 'Date importanti da rispettare.'),
        ],
      }),
  },
  {
    id: 'verbale',
    name: 'Verbale di riunione',
    kind: 'verbale',
    build: () =>
      base({
        title: 'Verbale di riunione',
        kind: 'verbale',
        sections: [
          sec('Partecipanti', 'Mario Rossi, Laura Bianchi'),
          sec('Decisioni prese', '1. Approvato il concept B\n2. Messa online del sito fissata per il 12 del mese'),
          sec('Azioni', 'Inviare la scaletta entro venerdì.'),
        ],
      }),
  },
  {
    id: 'istruzioni-cliente',
    name: 'Istruzioni per il cliente',
    kind: 'istruzioni',
    build: () =>
      base({
        title: 'Cosa ci serve per partire',
        kind: 'istruzioni',
        sections: [
          sec('Testi e foto', 'I testi delle pagine e le foto che volete usare. Se non li avete, possiamo scriverli e fotografare noi.'),
          sec('Accessi', 'Dominio, hosting, Google Analytics, Google Ads e profili social: ci bastano gli inviti come amministratori.'),
          sec('Dopo', 'Riceverete un link per vedere le bozze e lasciare commenti.'),
        ],
      }),
  },
]
