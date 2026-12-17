/**
 * Redirects for moved pages (301). A slug change writes one automatically (old address → new address);
 * editors add others by hand, e.g. addresses of an older site. The interceptor (src/proxy.ts) applies a
 * redirect only when nothing exists at the old address, so a live page always wins.
 */
import { asc, eq, inArray } from 'drizzle-orm'

import { getDb } from '@/db/client'
import * as s from '@/db/schema'
import { locales, type Locale } from '@/i18n/routing'
import { publicUrl } from '@/admin/site-url'

import { isTaxonomy, TABLES, type Ent } from './tables'

export interface RedirectRow {
  id: number
  from_path: string
  to_path: string
  auto: boolean
  created_at: Date
}

/**
 * Normalize an old address to the form the interceptor looks up: path only, leading and trailing "/",
 * lower case, no query. Full URLs are reduced to their path. Returns null when it cannot be a page path.
 */
export function normalizeFrom(input: string): string | null {
  let p = String(input || '').trim()
  if (!p) return null
  if (/^https?:\/\//i.test(p)) {
    try {
      p = new URL(p).pathname
    } catch {
      return null
    }
  }
  p = p.split(/[?#]/)[0]
  try {
    p = decodeURI(p)
  } catch {
    // keep as typed
  }
  if (!p.startsWith('/')) p = '/' + p
  p = p.replace(/\/{2,}/g, '/').toLowerCase()
  if (!p.endsWith('/')) p += '/'
  if (p === '/' || p === '/en/' || p === '/es/') return null
  if (/^\/(admin|api|_next)(\/|$)/.test(p)) return null
  const last = p.slice(0, -1).split('/').pop() || ''
  if (last.includes('.')) return null
  if (/\s/.test(p) || Array.from(p).length > 191) return null
  return p
}

/** Normalize a destination: a site path ("/…/") or a full http(s) address. Returns null when invalid. */
export function normalizeTo(input: string, siteHost?: string): string | null {
  let p = String(input || '').trim()
  if (!p || /\s/.test(p) || p.length > 500) return null
  if (/^https?:\/\//i.test(p)) {
    try {
      const u = new URL(p)
      if (siteHost && u.host === siteHost) p = u.pathname + u.search + u.hash
      else return u.toString()
    } catch {
      return null
    }
  }
  if (!p.startsWith('/') || p.startsWith('//')) return null
  const [path, rest = ''] = p.split(/(?=[?#])/)
  const last = path.split('/').pop() || ''
  return (path.endsWith('/') || last.includes('.') ? path : path + '/') + rest
}

/** Path part of a destination, lower case, for loop checks (null for other sites). */
const pathOf = (to: string): string | null => (to.startsWith('/') ? (to.split(/[?#]/)[0] || '/').toLowerCase() : null)

export async function listRedirects(): Promise<RedirectRow[]> {
  return (await getDb().select().from(s.redirects).orderBy(asc(s.redirects.from_path))) as RedirectRow[]
}

/** from → to for the interceptor. */
export async function redirectMap(): Promise<Record<string, string>> {
  const rows = await getDb().select({ from: s.redirects.from_path, to: s.redirects.to_path }).from(s.redirects)
  return Object.fromEntries(rows.map((r) => [r.from, r.to]))
}

/**
 * Add or replace `from → to`. Removes a redirect that starts at `to`, since a page lives there now.
 * With `flatten` (only when nothing lives at `from` any more), keeps chains one hop long: anything that
 * pointed at `from` now points at `to`. Returns false when it would point at itself.
 */
export async function putRedirect(from: string, to: string, auto: boolean, flatten = auto): Promise<boolean> {
  const db = getDb()
  const toPath = pathOf(to)
  if (toPath === from) return false
  if (toPath) await db.delete(s.redirects).where(eq(s.redirects.from_path, toPath))
  if (flatten) await db.update(s.redirects).set({ to_path: to }).where(eq(s.redirects.to_path, from))
  // A chain that came back to its own start would loop: drop it.
  const rows = (await db.select().from(s.redirects).where(eq(s.redirects.to_path, to))) as RedirectRow[]
  const loops = rows.filter((r) => r.from_path === toPath).map((r) => r.id)
  if (loops.length) await db.delete(s.redirects).where(inArray(s.redirects.id, loops))
  const [existing] = (await db.select({ id: s.redirects.id }).from(s.redirects).where(eq(s.redirects.from_path, from)).limit(1)) as { id: number }[]
  if (existing) await db.update(s.redirects).set({ to_path: to, auto }).where(eq(s.redirects.id, existing.id))
  else await db.insert(s.redirects).values({ from_path: from, to_path: to, auto })
  return true
}

export async function deleteRedirect(id: number): Promise<void> {
  await getDb().delete(s.redirects).where(eq(s.redirects.id, id))
}

/** Public address per language of an item, only where it is public (taxonomy terms always are). */
export async function liveUrls(ent: Ent, id: number): Promise<Partial<Record<Locale, string>>> {
  const { main, i18n } = TABLES[ent]
  const db = getDb()
  const rows = (await db
    .select({ locale: i18n.locale, slug: i18n.slug, available: i18n.available })
    .from(i18n)
    .where(eq(i18n.entity_id, id))) as { locale: string; slug: string | null; available: boolean }[]
  let template: string | undefined
  if (ent === 'pages') {
    const [m] = (await db.select({ template: main.template }).from(main).where(eq(main.id, id)).limit(1)) as { template: string }[]
    template = m?.template
    if (template === 'home') return {}
  }
  const out: Partial<Record<Locale, string>> = {}
  for (const r of rows) {
    if (!locales.includes(r.locale as Locale)) continue
    if (!isTaxonomy(ent) && !r.available) continue
    const url = publicUrl(ent, r.slug, r.locale as Locale, template)
    if (url) out[r.locale as Locale] = url
  }
  return out
}

/**
 * After a save: for each language where the item was public before and still is, at a new address,
 * send the old address to the new one. Also clears redirects that start where the item now lives.
 * Returns the redirects written.
 */
export async function recordMoves(before: Partial<Record<Locale, string>>, after: Partial<Record<Locale, string>>): Promise<{ from: string; to: string }[]> {
  const db = getDb()
  const now = Object.values(after).filter(Boolean) as string[]
  if (now.length) await db.delete(s.redirects).where(inArray(s.redirects.from_path, now.map((u) => u.toLowerCase())))
  const moved: { from: string; to: string }[] = []
  for (const l of locales) {
    const a = before[l]
    const b = after[l]
    if (!a || !b || a === b) continue
    const from = normalizeFrom(a)
    if (from && (await putRedirect(from, b, true))) moved.push({ from, to: b })
  }
  return moved
}
