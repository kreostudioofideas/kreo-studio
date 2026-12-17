export interface User {
  id: string
  name: string
  email: string
  brandName: string
  logo?: string
  color: string
  vat?: string
  theme: 'light' | 'dark' | 'auto'
  createdAt: string
}

export interface LineItem {
  id: string
  description: string
  qty: number
  price: number
  note?: string
}

export interface Option {
  id: string
  label: string // A, B, C
  title: string
  description: string
  items: LineItem[]
}

export interface Picture {
  id: string
  src: string // 'idb:<id>' (stored in IndexedDB) or a data: URL
  caption: string
}

export interface Step {
  id: string
  when: string
  title: string
  note: string
}

export interface Section {
  id: string
  title: string
  body: string
  /** text (default), a picture gallery, or a schedule */
  kind?: 'text' | 'gallery' | 'steps'
  pictures?: Picture[]
  steps?: Step[]
}

export type DocKind = 'preventivo' | 'proposta' | 'report' | 'brief' | 'verbale' | 'istruzioni'
export type DocStatus = 'draft' | 'sent' | 'signed' | 'expired'

export interface OpenEvent {
  at: string
  device: string
  browser: string
  place: string
}

export interface Signature {
  name: string
  email: string
  optionId?: string
  license?: string
  note: string
  signedAt: string
  hash: string
  device: string
}

export interface DocContent {
  title: string
  kind: DocKind
  /** Kreo's own labels for sorting work (Sito web, Campagne, Social…). Never shown to the client. */
  categories?: string[]
  clientName: string
  clientEmail: string
  clientPhone: string
  intro: string
  /** cover photo shown full-bleed behind the title */
  cover?: string
  sections: Section[]
  /** where the options block sits among the sections (default 0: before all) */
  optionsAt?: number
  options: Option[]
  licenses: string[]
  vatRate: number
  expiresAt?: string
  style: string
}

export interface Doc extends DocContent {
  id: string
  ownerId: string
  status: DocStatus
  createdAt: string
  updatedAt: string
  sentAt?: string
  opens: OpenEvent[]
  signature?: Signature
  undo: DocContent[]
}

export interface DFile {
  id: string
  name: string
  path: string
  type: string
  size: number
}

export interface DVersion {
  n: number
  description: string
  publishedAt?: string
  files: DFile[]
}

export interface DNote {
  id: string
  author: string
  text: string
  version: number
  fileId?: string
  time?: number
  done: boolean
  at: string
}

export interface DEvent {
  type: 'visit' | 'play' | 'progress' | 'download' | 'approve' | 'changes'
  at: string
  device: string
  place: string
  fileId?: string
  value?: number
}

export type DeliveryStatus = 'draft' | 'sent' | 'approved' | 'changes'

export interface Delivery {
  id: string
  ownerId: string
  docId?: string
  title: string
  clientName: string
  clientEmail: string
  clientPhone: string
  message: string
  language: 'it' | 'en'
  theme: 'light' | 'dark'
  password?: string
  expiresAt: string
  status: DeliveryStatus
  versions: DVersion[]
  notes: DNote[]
  events: DEvent[]
  createdAt: string
  sentAt?: string
}

export interface Notification {
  id: string
  userId: string
  text: string
  link: string
  at: string
  read: boolean
}

/** A person at Kreo who can sign in. Admins also manage the team. */
export interface Member {
  email: string
  name?: string
  role: 'admin' | 'member'
  addedAt: string
}

export interface DB {
  /** The studio itself: brand, colours and the email clients see. One record. */
  users: User[]
  sessionUserId?: string
  /** Who at Kreo can sign in. */
  members: Member[]
  /** Which member is signed in on this browser. */
  sessionEmail?: string
  docs: Doc[]
  deliveries: Delivery[]
  otps: Record<string, { code: string; email: string; exp: number }>
  usage: Record<string, number> // `${userId}:${kind}:${YYYY-MM}`
  notifications: Notification[]
}
