'use client'

import { useActionState } from 'react'

import { clearCacheAction, type CacheState } from './global-actions'
import type { Dict } from './i18n'

/** Top-bar button: clears the site caches and says so next to the button. */
export function ClearCacheButton({ t }: { t: Dict }) {
  const [state, action, pending] = useActionState<CacheState, FormData>(clearCacheAction, {})
  return (
    <form action={action} className="adm-cache">
      <button type="submit" className="adm-btn adm-btn--small" title={t.clearCacheHelp} disabled={pending}>
        {pending ? t.clearingCache : t.clearCache}
      </button>
      {state.message ? (
        <span className="adm-cache__msg" role="status">
          {state.message}
        </span>
      ) : null}
    </form>
  )
}
