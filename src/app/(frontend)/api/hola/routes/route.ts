import { redirectMap } from '@/lib/content/redirects'
import { routeIndex } from '@/lib/content/routes'

export const dynamic = 'force-dynamic'

/**
 * Every existing public slug per collection and locale, plus the redirects for moved pages;
 * read by src/proxy.ts to answer unknown URLs with a 301 or a 404.
 */
export async function GET() {
  const [index, redirects] = await Promise.all([routeIndex(), redirectMap().catch(() => ({}))])
  return Response.json({ ...index, redirects }, { headers: { 'Cache-Control': 'no-store' } })
}
