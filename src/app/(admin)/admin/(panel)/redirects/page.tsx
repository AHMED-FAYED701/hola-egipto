import { ConfirmButton } from '@/admin/form/ConfirmButton'
import { addRedirectAction, deleteRedirectAction } from '@/admin/redirect-actions'
import { adminDict } from '@/admin/server'
import { requireUser } from '@/lib/auth'
import { listRedirects } from '@/lib/content/redirects'
import { routeIndex } from '@/lib/content/routes'
import { existsIn, matchPath } from '@/lib/route-match'

export const metadata = { title: 'Redirects' }

type Props = { searchParams: Promise<{ saved?: string; deleted?: string; err?: string; from?: string; to?: string }> }

/** Redirects for moved pages: the automatic ones (slug changes) and manual ones, with add and delete. */
export default async function RedirectsPage({ searchParams }: Props) {
  await requireUser('/admin/redirects')
  const { lang, t } = await adminDict()
  const sp = await searchParams
  const [rows, index] = await Promise.all([listRedirects(), routeIndex()])
  const live = (path: string) => {
    const m = matchPath(path)
    return Boolean(m && existsIn(index, m))
  }
  const dt = new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'en-GB', { dateStyle: 'medium', timeZone: 'Africa/Cairo' })
  const err = sp.err === 'from' ? t.redirectBadFrom : sp.err === 'to' ? t.redirectBadTo : sp.err === 'self' ? t.redirectSelf : ''
  return (
    <>
      <h1>{t.redirects}</h1>
      <p className="adm-help">{t.redirectsIntro}</p>
      {sp.saved || sp.deleted ? (
        <p className="adm-flash" role="status">
          {sp.deleted ? t.deleted : t.saved}
        </p>
      ) : null}
      {err ? (
        <p className="adm-flash adm-flash--error" role="alert">
          {err}
        </p>
      ) : null}
      <section className="adm-panel">
        <h2>{t.redirectAdd}</h2>
        <form action={addRedirectAction} className="adm-redirect-form">
          <div className="adm-field">
            <label htmlFor="rd-from">{t.redirectFrom}</label>
            <input id="rd-from" name="from" required maxLength={300} defaultValue={err ? sp.from : ''} placeholder="/viejo-tour/" />
            <p className="adm-help">{t.redirectFromHelp}</p>
          </div>
          <div className="adm-field">
            <label htmlFor="rd-to">{t.redirectTo}</label>
            <input id="rd-to" name="to" required maxLength={500} defaultValue={err ? sp.to : ''} placeholder="/viajes-a-egipto/…/" />
            <p className="adm-help">{t.redirectToHelp}</p>
          </div>
          <div>
            <button type="submit" className="adm-btn adm-btn--primary">
              {t.redirectAdd}
            </button>
          </div>
        </form>
      </section>
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead>
            <tr>
              <th>{t.redirectFrom}</th>
              <th>{t.redirectTo}</th>
              <th>{t.redirectType}</th>
              <th>{t.redirectCreated}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <a href={r.from_path} target="_blank" rel="noopener">
                    {r.from_path}
                  </a>
                  {live(r.from_path) ? <div className="adm-muted">{t.redirectShadowed}</div> : null}
                </td>
                <td className="adm-break">
                  <a href={r.to_path} target="_blank" rel="noopener">
                    {r.to_path}
                  </a>
                </td>
                <td>
                  <span className={r.auto ? 'adm-badge' : 'adm-badge adm-badge--off'}>{r.auto ? t.redirectAuto : t.redirectManual}</span>
                </td>
                <td>{dt.format(r.created_at)}</td>
                <td>
                  <form action={deleteRedirectAction.bind(null, r.id)}>
                    <ConfirmButton label={t.delete} confirm={t.deleteConfirm} />
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length ? <p className="adm-muted">{t.redirectNone}</p> : null}
      </div>
    </>
  )
}
