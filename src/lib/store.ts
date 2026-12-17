import { useSyncExternalStore } from 'react'
import type { DB, Doc, DocContent, Member, User } from './types'

/**
 * Prototype persistence: everything lives in localStorage so the full flow
 * (owner + client) works in one browser without a backend. Open the client
 * link in another tab: changes sync live via the `storage` event.
 */
const KEY = 'firmalo:db:v1'

/** The first administrator. Admins can add the rest of the team from Impostazioni. */
export const FIRST_ADMIN = 'cristian@kreostudio.it'

const empty = (): DB => ({ users: [], members: [], docs: [], deliveries: [], otps: {}, usage: {}, notifications: [] })

function load(): DB {
  try {
    const d: DB = { ...empty(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }
    // the old default ink was blue: move it to the new black default
    d.users.forEach((u) => u.color?.toLowerCase() === '#2236c4' && (u.color = '#111111'))
    // plans, trials and subdomains are gone: this is Kreo's own tool
    d.users.forEach((u) => {
      const x = u as User & Record<string, unknown>
      delete x.plan, delete x.billing, delete x.trialEndsAt, delete x.subdomain, delete x.trade
    })
    // there is always at least one administrator
    if (!d.members?.some((m) => m.role === 'admin')) d.members = [{ email: FIRST_ADMIN, role: 'admin', addedAt: new Date().toISOString() }, ...(d.members || [])]
    // a session from before the team existed is not a member: sign it out
    if (!d.sessionEmail) d.sessionUserId = undefined
    return d
  } catch {
    return empty()
  }
}

let db: DB = load()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

window.addEventListener('storage', (e) => {
  if (e.key === KEY) {
    db = load()
    emit()
  }
})

export function getDB() {
  return db
}

export function update(fn: (d: DB) => void) {
  const next = structuredClone(db)
  fn(next)
  db = next
  localStorage.setItem(KEY, JSON.stringify(db))
  emit()
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useDB(): DB {
  return useSyncExternalStore(subscribe, () => db)
}

/** The studio, when someone from the team is signed in. */
export function useUser(): User | undefined {
  const d = useDB()
  if (!d.sessionEmail || !findMemberIn(d, d.sessionEmail)) return undefined
  return d.users.find((u) => u.id === d.sessionUserId)
}

const findMemberIn = (d: DB, email: string) => d.members.find((m) => m.email.toLowerCase() === email.trim().toLowerCase())
export const findMember = (email: string) => findMemberIn(db, email)

/** The person signed in. */
export function useMember(): Member | undefined {
  const d = useDB()
  return d.sessionEmail ? findMemberIn(d, d.sessionEmail) : undefined
}

export const uid = (n = 10) => {
  const a = 'abcdefghijkmnpqrstuvwxyz23456789'
  let s = ''
  const r = crypto.getRandomValues(new Uint8Array(n))
  for (const x of r) s += a[x % a.length]
  return s
}

export const now = () => new Date().toISOString()

/** Days a delivery link stays open by default. */
export const LINK_DAYS = 90

// ---------- auth ----------

/** Kreo's own house details: the studio record starts from these. */
export const KREO = { brandName: 'Kreo Studio', email: 'info@kreostudio.it', color: '#08090b', logo: '/brand/kreo-logo.svg' }

/** Signs a team member in. The studio record is created the first time anyone enters. */
export function logIn(email: string) {
  update((d) => {
    let studio = d.users[0]
    if (!studio) {
      studio = { id: uid(), name: KREO.brandName, email: KREO.email, brandName: KREO.brandName, logo: KREO.logo, color: KREO.color, theme: 'auto', createdAt: now() }
      d.users.push(studio)
    }
    d.sessionUserId = studio.id
    d.sessionEmail = findMemberIn(d, email)!.email
  })
}

export function logout() {
  update((d) => {
    d.sessionUserId = undefined
    d.sessionEmail = undefined
  })
}

/** Adds someone to the team, or changes their role. */
export function saveMember(email: string, role: Member['role']) {
  update((d) => {
    const m = findMemberIn(d, email)
    if (m) m.role = role
    else d.members.push({ email: email.trim().toLowerCase(), role, addedAt: now() })
  })
}

export function updateMember(email: string, patch: Partial<Pick<Member, 'name' | 'role'>>) {
  update((d) => {
    const m = findMemberIn(d, email)
    if (m) Object.assign(m, patch)
  })
}

export function removeMember(email: string) {
  update((d) => {
    d.members = d.members.filter((m) => m.email.toLowerCase() !== email.toLowerCase())
  })
}

export function updateUser(id: string, patch: Partial<User>) {
  update((d) => {
    const u = d.users.find((x) => x.id === id)
    if (u) Object.assign(u, patch)
  })
}

export function notify(userId: string, text: string, link: string) {
  update((d) => {
    d.notifications.unshift({ id: uid(), userId, text, link, at: now(), read: false })
  })
}

// ---------- docs ----------

export const contentOf = (doc: Doc): DocContent => ({
  title: doc.title,
  kind: doc.kind,
  categories: doc.categories,
  clientName: doc.clientName,
  clientEmail: doc.clientEmail,
  clientPhone: doc.clientPhone,
  intro: doc.intro,
  sections: doc.sections,
  options: doc.options,
  licenses: doc.licenses,
  vatRate: doc.vatRate,
  expiresAt: doc.expiresAt,
  style: doc.style,
})

export function createDoc(ownerId: string, content: DocContent): Doc {
  const doc: Doc = {
    ...structuredClone(content),
    id: uid(12),
    ownerId,
    status: 'draft',
    createdAt: now(),
    updatedAt: now(),
    opens: [],
    undo: [],
  }
  update((d) => {
    d.docs.unshift(doc)
  })
  return doc
}

export function updateDoc(id: string, fn: (doc: Doc) => void, { snapshot = false } = {}) {
  update((d) => {
    const doc = d.docs.find((x) => x.id === id)
    if (!doc) return
    if (snapshot) doc.undo = [structuredClone(contentOf(doc)), ...doc.undo].slice(0, 20)
    fn(doc)
    doc.updatedAt = now()
  })
}

export function docStatus(doc: Doc) {
  if (doc.status !== 'signed' && doc.expiresAt && new Date(doc.expiresAt) < new Date()) return 'expired'
  return doc.status
}

export const optionTotal = (o: { items: { qty: number; price: number }[] }) =>
  o.items.reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.price) || 0), 0)
