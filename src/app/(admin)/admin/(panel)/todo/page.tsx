import Link from 'next/link'

import { adminDict } from '@/admin/server'
import { pendingAltCount, TODO_ENTS, todoItems, type TodoIssue } from '@/admin/todo'
import { requireUser } from '@/lib/auth'

export const metadata = { title: 'To finish' }

/** Content with parts still missing, grouped by type, with links to the section to fix. */
export default async function TodoPage() {
  await requireUser('/admin/todo')
  const { lang, t } = await adminDict()
  const [items, alts] = await Promise.all([todoItems(lang), pendingAltCount()])
  const chips = (list: TodoIssue[]) =>
    list.length ? (
      <ul className="adm-chips">
        {list.map((x, i) => (
          <li key={i}>{x.text}</li>
        ))}
      </ul>
    ) : (
      <span className="adm-muted">✓</span>
    )
  return (
    <>
      <h1>{t.todo}</h1>
      <p className="adm-help">{t.todoIntro}</p>
      {!items.length && !alts ? <p className="adm-flash">{t.todoNone}</p> : null}
      {alts ? (
        <p>
          <Link href="/admin/images">
            {t.todoImages}: {alts}
          </Link>
        </p>
      ) : null}
      {TODO_ENTS.map((ent) => {
        const rows = items.filter((x) => x.ent === ent)
        if (!rows.length) return null
        return (
          <section key={ent} className="adm-panel" aria-labelledby={`todo-${ent}`}>
            <h2 id={`todo-${ent}`}>
              {t[ent]} <span className="adm-muted">({rows.length})</span>
            </h2>
            <div className="adm-table-wrap">
              <table className="adm-table adm-todo">
                <thead>
                  <tr>
                    <th>{lang === 'es' ? 'Título' : 'Title'}</th>
                    <th>ES</th>
                    <th>EN</th>
                    <th>{t.shared}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <Link href={`/admin/${ent}/${r.id}?tab=${r.issues[0].sec}`}>{r.title}</Link>
                      </td>
                      <td>{chips(r.issues.filter((x) => x.lang === 'es'))}</td>
                      <td>{chips(r.issues.filter((x) => x.lang === 'en'))}</td>
                      <td>{chips(r.issues.filter((x) => x.lang === null))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )
      })}
    </>
  )
}
