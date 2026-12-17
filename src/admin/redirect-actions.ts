'use server'

import { redirect } from 'next/navigation'

import { requireUser } from '@/lib/auth'
import { deleteRedirect, normalizeFrom, normalizeTo, putRedirect } from '@/lib/content/redirects'
import { routeIndex } from '@/lib/content/routes'
import { existsIn, matchPath } from '@/lib/route-match'
import { revalidateSite } from '@/lib/revalidate'
import { siteUrl } from '@/lib/site'

/** Add (or replace) a manual redirect from the admin. */
export async function addRedirectAction(data: FormData): Promise<void> {
  await requireUser('/admin/redirects')
  const rawFrom = String(data.get('from') || '')
  const rawTo = String(data.get('to') || '')
  const back = (err: string) => redirect(`/admin/redirects?err=${err}&from=${encodeURIComponent(rawFrom.slice(0, 300))}&to=${encodeURIComponent(rawTo.slice(0, 500))}`)
  const from = normalizeFrom(rawFrom)
  if (!from) back('from')
  const to = normalizeTo(rawTo, new URL(siteUrl()).host)
  if (!to) back('to')
  // Chains are shortened only when no page lives at the old address (otherwise links to it stay valid).
  const m = matchPath(from as string)
  const live = Boolean(m && existsIn(await routeIndex(), m))
  if (!(await putRedirect(from as string, to as string, false, !live))) back('self')
  revalidateSite()
  redirect('/admin/redirects?saved=1')
}

export async function deleteRedirectAction(id: number): Promise<void> {
  await requireUser('/admin/redirects')
  if (Number.isInteger(id) && id > 0) await deleteRedirect(id)
  revalidateSite()
  redirect('/admin/redirects?deleted=1')
}
