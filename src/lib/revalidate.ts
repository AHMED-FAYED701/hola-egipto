import 'server-only'

import fs from 'node:fs/promises'
import path from 'node:path'

import { revalidatePath } from 'next/cache'

/**
 * Revalidate the whole front end (contracts §16) and tell the interceptor to refresh its slug index.
 * Pages cross-link heavily (cards, menus, related trips), so every content save revalidates the layout.
 */
export function revalidateSite(): void {
  revalidatePath('/', 'layout')
  ;(globalThis as { __holaRoutesStamp?: number }).__holaRoutesStamp = Date.now()
}

/**
 * Next.js keeps stored copies under `.next/cache` next to the running server:
 * `images` (optimized images, kept for hours) and `fetch-cache` / `prerender` (stored data and pages).
 * Clearing them is always safe: they are rebuilt on the next request.
 */
const CACHE_DIRS = ['images', 'fetch-cache', 'prerender']

/** The admin "Clear cache" button: revalidate everything, then empty the stored copies on disk. */
export async function clearSiteCaches(): Promise<{ cleared: string[] }> {
  revalidateSite()
  const root = path.join(/*turbopackIgnore: true*/ process.cwd(), '.next', 'cache')
  const cleared: string[] = []
  for (const dir of CACHE_DIRS) {
    const abs = path.join(/*turbopackIgnore: true*/ root, dir)
    try {
      await fs.rm(abs, { recursive: true, force: true })
      cleared.push(dir)
    } catch (e) {
      console.warn(`[cache] could not clear ${dir}: ${(e as { code?: string }).code || (e as Error).message}`)
    }
  }
  console.log(`[cache] cleared from the admin: ${cleared.join(', ') || 'nothing'}`)
  return { cleared }
}
