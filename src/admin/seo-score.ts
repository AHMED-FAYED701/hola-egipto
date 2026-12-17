/**
 * SEO checks for one language of an item, shared by the editor's SEO tab and the list pages,
 * and the draft meta title/description built from the item's own words. Pure: no server or browser APIs.
 */
import { parseJsonLd } from '@/lib/jsonld'

type Rec = Record<string, unknown>
type Lang = 'es' | 'en'

export type SeoKey = 'available' | 'slug' | 'meta_title' | 'meta_description' | 'image' | 'schema'
export interface SeoItem {
  key: SeoKey
  ok: boolean
  /** Character count for the meta fields (0 = empty). */
  n?: number
}

const len = (v: unknown) => Array.from(String(v ?? '').trim()).length

/** The checks that apply to this item; `has` says whether the entity has a field. */
export function seoItems(rec: Rec, main: Rec, has: (name: string) => boolean): SeoItem[] {
  const items: SeoItem[] = []
  if ('available' in rec) items.push({ key: 'available', ok: Boolean(rec.available) })
  items.push({ key: 'slug', ok: Boolean(String(rec.slug || '').trim()) })
  if (has('seo_meta_title')) {
    const n = len(rec.seo_meta_title)
    items.push({ key: 'meta_title', ok: n >= 30 && n <= 60, n })
  }
  if (has('seo_meta_description')) {
    const n = len(rec.seo_meta_description)
    items.push({ key: 'meta_description', ok: n >= 70 && n <= 160, n })
  }
  if (has('seo_og_image_id') || has('featured_image_id') || has('hero_id')) {
    items.push({ key: 'image', ok: Boolean(main.seo_og_image_id || main.featured_image_id || main.hero_id) })
  }
  const schema = String(rec.seo_schema ?? '').trim()
  if (schema) items.push({ key: 'schema', ok: !parseJsonLd(schema).error })
  return items
}

/** One line of text for a check, in the admin language. */
export function seoText(x: SeoItem, ui: Lang): string {
  const es = ui === 'es'
  switch (x.key) {
    case 'available':
      return x.ok ? (es ? 'Publicado en este idioma' : 'Published in this language') : es ? 'No publicado en este idioma: Google no lo verá' : 'Not published in this language: Google won’t see it'
    case 'slug':
      return es ? 'Slug (dirección de la página)' : 'Slug (page address)'
    case 'meta_title':
      return x.n ? (es ? `Meta título: ${x.n} caracteres (ideal 30–60)` : `Meta title: ${x.n} characters (ideal 30–60)`) : es ? 'Meta título vacío (se usa el automático)' : 'Meta title empty (the automatic one is used)'
    case 'meta_description':
      return x.n ? (es ? `Meta descripción: ${x.n} caracteres (ideal 70–160)` : `Meta description: ${x.n} characters (ideal 70–160)`) : es ? 'Meta descripción vacía (se usa el extracto)' : 'Meta description empty (the excerpt is used)'
    case 'image':
      return es ? 'Imagen para compartir (OG o destacada)' : 'Share image (OG or featured)'
    case 'schema':
      return x.ok ? (es ? 'Schema propio válido' : 'Own schema is valid') : es ? 'Schema propio con errores' : 'Own schema has errors'
  }
}

/** Plain text from Markdown: no headings marks, links, emphasis, shortcodes or line breaks. */
export function plainText(md: string): string {
  return String(md || '')
    .replace(/\[\[[^\]]*\]\]/g, ' ')
    .replace(/^:::.*$/gm, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/[*_`>|]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Up to `max` characters, ending at a sentence when one fits from `min` on, otherwise at a word. */
export function fitText(text: string, max: number, min: number): string {
  const t = text.trim()
  if (Array.from(t).length <= max) return t
  const cut = Array.from(t).slice(0, max).join('')
  const ends = [...cut.matchAll(/[.!?](?=\s|$)/g)].map((m) => (m.index as number) + 1)
  const last = ends.filter((i) => i >= min).pop()
  if (last) return cut.slice(0, last).trim()
  return Array.from(t).slice(0, max - 1).join('').replace(/\s+\S*$/, '').replace(/[,;:\s]+$/, '') + '…'
}

const BRAND = 'Hola Egipto'

/**
 * Draft meta title and description from the item's own text (title, excerpt, intro, overview…).
 * Nothing is invented: when there is no text to use, the field stays empty.
 */
export function draftMeta(rec: Rec): { title: string; description: string } {
  const name = String(rec.title || rec.h1 || rec.name || '').trim()
  let title = ''
  if (name) {
    const withBrand = `${name} · ${BRAND}`
    title = Array.from(withBrand).length <= 60 ? withBrand : fitText(name, 60, 30)
  }
  const sources = ['excerpt', 'intro', 'tagline', 'subtitle', 'overview', 'seo_text', 'content']
  let description = ''
  for (const k of sources) {
    const text = plainText(typeof rec[k] === 'string' ? (rec[k] as string) : '')
    if (Array.from(text).length < 40) continue
    description = fitText(text, 155, 70)
    break
  }
  return { title, description }
}
