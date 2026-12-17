import 'server-only'

/**
 * "To finish" list: content with parts still missing, per language — a missing translation, an
 * unpublished language, empty SEO fields, no main image, sample content, or "[verificar]"-style notes
 * left in the text. Each issue names the editor section where it is fixed.
 */
import { count, eq, like, or } from 'drizzle-orm'

import { getDb } from '@/db/client'
import * as s from '@/db/schema'
import { adminFullRows } from '@/lib/content/admin'
import { CONTENT, type Ent } from '@/lib/content/tables'

import { type Sec, secOf } from './form/sections'
import type { Field } from './spec'
import { ENTITY_SPECS } from './spec'

type Lang = 'es' | 'en'
type Rec = Record<string, unknown>

export interface TodoIssue {
  lang: Lang | null
  text: string
  sec: Sec
}
export interface TodoItem {
  ent: Ent
  id: number
  title: string
  issues: TodoIssue[]
}

export const TODO_ENTS: Ent[] = [...CONTENT, 'pages']

/** Notes left for later in the text: [verificar …], [verify …], [pendiente], [pending], [TODO], lorem ipsum. */
const NOTE = /\[(?:verificar|verify|pendiente|pending|todo)\b[^\]]{0,80}\]|lorem ipsum/i

const filled = (v: unknown) => String(v ?? '').trim() !== ''

function noteIn(v: unknown): string | null {
  if (v === null || v === undefined) return null
  const m = NOTE.exec(typeof v === 'string' ? v : JSON.stringify(v))
  return m ? m[0] : null
}

export async function todoItems(ui: Lang): Promise<TodoItem[]> {
  const es = ui === 'es'
  const out: TodoItem[] = []
  for (const ent of TODO_ENTS) {
    const spec = ENTITY_SPECS[ent]
    const names = new Set([...spec.shared, ...spec.localized].map((f) => f.name))
    const label = (f: Field) => f.label[ui]
    for (const r of await adminFullRows(ent)) {
      const issues: TodoIssue[] = []
      const main = r.main as Rec
      if (main.hola_sample) issues.push({ lang: null, sec: 'general', text: es ? 'Contenido de muestra: sustitúyelo o elimínalo' : 'Sample content: replace or delete it' })
      const img = names.has('featured_image_id') ? 'featured_image_id' : names.has('hero_id') ? 'hero_id' : null
      if (img && !main[img] && !(ent === 'pages' && main.template !== 'default')) issues.push({ lang: null, sec: 'media', text: es ? 'Sin imagen principal' : 'No main image' })
      for (const f of spec.shared) {
        const note = noteIn(main[f.name])
        if (note) issues.push({ lang: null, sec: secOf(f), text: `${note} · ${label(f)}` })
      }
      for (const l of ['es', 'en'] as const) {
        const rec = r.i18n[l]
        if (!rec || !filled(rec.title ?? rec.name)) {
          issues.push({ lang: l, sec: 'general', text: es ? 'Sin traducción' : 'Not translated' })
          continue
        }
        if (!rec.available) issues.push({ lang: l, sec: 'general', text: es ? 'No publicado' : 'Not published' })
        if (!filled(rec.slug)) issues.push({ lang: l, sec: 'general', text: es ? 'Sin slug' : 'No slug' })
        if (names.has('excerpt') && !filled(rec.excerpt)) issues.push({ lang: l, sec: 'general', text: es ? 'Sin extracto' : 'No excerpt' })
        if (names.has('seo_meta_title') && !filled(rec.seo_meta_title)) issues.push({ lang: l, sec: 'seo', text: es ? 'Sin meta título' : 'No meta title' })
        if (names.has('seo_meta_description') && !filled(rec.seo_meta_description)) issues.push({ lang: l, sec: 'seo', text: es ? 'Sin meta descripción' : 'No meta description' })
        for (const f of spec.localized) {
          const note = noteIn(rec[f.name])
          if (note) issues.push({ lang: l, sec: secOf(f), text: `${note} · ${label(f)}` })
        }
      }
      if (!issues.length) continue
      const title = String(r.i18n.es?.title || r.i18n.es?.name || r.i18n.en?.title || r.i18n.en?.name || `#${r.id}`)
      out.push({ ent, id: r.id, title, issues })
    }
  }
  return out
}

/** Images whose alt text still starts with "[pendiente]" / "[pending]" or is empty. */
export async function pendingAltCount(): Promise<number> {
  const [row] = await getDb()
    .select({ n: count() })
    .from(s.images)
    .where(or(like(s.images.alt_es, '[pendiente]%'), like(s.images.alt_en, '[pending]%'), eq(s.images.alt_es, ''), eq(s.images.alt_en, '')))
  return Number(row?.n ?? 0)
}

/** Number of items with something to finish (dashboard card). */
export async function todoCount(ui: Lang): Promise<number> {
  return (await todoItems(ui)).length
}

