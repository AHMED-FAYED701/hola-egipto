/**
 * Editor sections: the long entity form is split into tabs (General, Content, Photos, Itinerary,
 * Prices & booking, Details, SEO). A field's tab comes from its name, then from its kind.
 */
import type { Field, FormSpec, L } from '../spec'

export type Sec = 'general' | 'content' | 'media' | 'itinerary' | 'pricing' | 'details' | 'seo'

const l = (es: string, en: string): L => ({ es, en })

export const SECTIONS: { id: Sec; label: L }[] = [
  { id: 'general', label: l('General', 'General') },
  { id: 'content', label: l('Contenido', 'Content') },
  { id: 'media', label: l('Fotos', 'Photos') },
  { id: 'itinerary', label: l('Itinerario', 'Itinerary') },
  { id: 'pricing', label: l('Precios y reservas', 'Prices & booking') },
  { id: 'details', label: l('Detalles y FAQ', 'Details & FAQ') },
  { id: 'seo', label: l('SEO', 'SEO') },
]

const BY_NAME: Record<string, Sec> = {
  // content
  subtitle: 'content',
  overview: 'content',
  content: 'content',
  highlights: 'content',
  tagline: 'content',
  how_to_get_there: 'content',
  nearest_airport: 'content',
  top_sights: 'content',
  sections: 'content',
  intro: 'content',
  h1: 'content',
  seo_text: 'content',
  author_name: 'content',
  // itinerary and departures
  itinerary: 'itinerary',
  start_dates: 'itinerary',
  start_times: 'itinerary',
  pickup_areas: 'itinerary',
  // prices and booking
  price_from_eur: 'pricing',
  price_from_usd: 'pricing',
  price_basis: 'pricing',
  price_note: 'pricing',
  group_type: 'pricing',
  group_min: 'pricing',
  group_max: 'pricing',
  availability_days: 'pricing',
  cancellation_policy: 'pricing',
  cancellation_override: 'pricing',
  booking_mode: 'pricing',
  booking_url: 'pricing',
  child_price_eur: 'pricing',
  child_price_usd: 'pricing',
  cabins: 'pricing',
  // details
  includes: 'details',
  excludes: 'details',
  what_to_bring: 'details',
  season_note: 'details',
  faq: 'details',
  faq_groups: 'details',
}

export function secOf(f: Field): Sec {
  const byName = BY_NAME[f.name]
  if (byName) return byName
  if (f.kind === 'jsonld' || f.name.startsWith('seo_')) return 'seo'
  if (f.kind === 'image' || f.kind === 'images') return 'media'
  if (f.kind === 'markdown') return 'content'
  return 'general'
}

/** Field name → section, for both shared and localized fields (used to place validation errors). */
export function sectionMap(spec: FormSpec): Map<string, Sec> {
  const m = new Map<string, Sec>()
  for (const f of [...spec.shared, ...spec.localized]) m.set(f.name, secOf(f))
  return m
}

/** Section of an error key such as "main.price_from_eur", "joins.destinations" or "es.itinerary.0.title". */
export function secOfError(key: string, map: Map<string, Sec>): Sec {
  const [, name] = key.split('.')
  return map.get(name ?? '') ?? 'general'
}

/** Recommended lengths for search results (characters). */
export const SEO_RANGES: Record<string, [number, number]> = {
  seo_meta_title: [30, 60],
  seo_meta_description: [70, 160],
  excerpt: [50, 155],
}
