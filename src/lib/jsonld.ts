/**
 * Custom JSON-LD written in the admin (per page and site-wide). Accepts plain JSON (one object or an array)
 * or the snippet as tools hand it out: one or more <script type="application/ld+json">…</script> blocks.
 * Plain data only, shared by the admin form (validation) and the pages (rendering).
 */

export type JsonLdNode = Record<string, unknown>

const SCRIPT_RE = /<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi

/** The JSON texts inside the value: each <script> body, or the whole value when it has no <script>. */
function chunks(raw: string): string[] {
  const text = raw.trim()
  if (!text) return []
  if (!/<script\b/i.test(text)) return [text]
  return [...text.matchAll(SCRIPT_RE)].map((m) => m[1].trim()).filter(Boolean)
}

/** Parsed nodes, or an error message (English, short) when the value is not valid JSON-LD. */
export function parseJsonLd(raw: unknown): { nodes: JsonLdNode[]; error?: undefined } | { nodes?: undefined; error: string } {
  if (raw === null || raw === undefined) return { nodes: [] }
  const text = String(raw)
  if (!text.trim()) return { nodes: [] }
  const parts = chunks(text)
  if (!parts.length) return { error: 'no JSON found inside <script>' }
  const nodes: JsonLdNode[] = []
  for (const part of parts) {
    let value: unknown
    try {
      value = JSON.parse(part)
    } catch (e) {
      return { error: (e as Error).message.slice(0, 160) }
    }
    const list = Array.isArray(value) ? value : [value]
    for (const n of list) {
      if (!n || typeof n !== 'object' || Array.isArray(n)) return { error: 'each item must be a JSON object { … }' }
      nodes.push(n as JsonLdNode)
    }
  }
  return { nodes }
}

/** Nodes to render; invalid values render nothing (the admin refuses to save them anyway). */
export function jsonLdNodes(raw: unknown): JsonLdNode[] {
  return parseJsonLd(raw).nodes ?? []
}
