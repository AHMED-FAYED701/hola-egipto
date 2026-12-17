'use client'

import { useActionState, useEffect, useId, useMemo, useRef, useState } from 'react'

import { parseJsonLd } from '@/lib/jsonld'
import { slugify } from '@/lib/slug'

import type { Dict } from '../i18n'
import type { Field, FormSpec, L } from '../spec'
import { SECTIONS, type Sec, SEO_RANGES, secOf, secOfError, sectionMap } from './sections'
import type { FormDoc, FormOptions, FormState, ImageOpt, Rec, RefOpt, TripOpt } from './types'
import { uploadOne } from './upload-client'

type Lang = 'es' | 'en'
interface Ctx {
  ui: Lang
  t: Dict
  options: FormOptions
  errors: Record<string, string>
  preview: (md: string) => Promise<string>
  addImage: (img: ImageOpt) => void
}

const lab = (l: L, ui: Lang) => l[ui]
const asArr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : [])
const move = <T,>(arr: T[], i: number, d: number): T[] => {
  const j = i + d
  if (j < 0 || j >= arr.length) return arr
  const out = arr.slice()
  ;[out[i], out[j]] = [out[j], out[i]]
  return out
}

/** Empty value for a new list row of `fields`. */
function emptyRow(fields: Field[]): Rec {
  const r: Rec = {}
  for (const f of fields) r[f.name] = f.kind === 'bool' ? false : ['strings', 'list', 'refs', 'images', 'multiselect', 'blocks', 'trips'].includes(f.kind) ? [] : f.kind === 'group' ? emptyRow(f.fields) : f.kind === 'number' || f.kind === 'ref' || f.kind === 'image' ? null : ''
  return r
}

function Err({ path, ctx }: { path: string; ctx: Ctx }) {
  const e = ctx.errors[path]
  return e ? (
    <p className="adm-error" role="alert">
      {e}
    </p>
  ) : null
}

function Thumb({ img }: { img: ImageOpt | undefined }) {
  if (!img) return <span className="adm-thumb adm-thumb--empty" aria-hidden="true" />
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="adm-thumb" src={img.path} alt={img.alt} width={96} height={Math.round((96 * img.height) / img.width)} loading="lazy" />
}

/** Image library picker in a <dialog>: choose an existing image or upload a new one (picked at once). */
function ImagePicker({ ctx, onPick, label }: { ctx: Ctx; onPick: (id: number) => void; label: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const list = ctx.options.images.filter((i) => !q || (i.path + ' ' + i.alt).toLowerCase().includes(q.toLowerCase()))

  async function onFile(input: HTMLInputElement) {
    const file = input.files?.[0]
    if (!file) return
    setBusy(true)
    setErr('')
    const r = await uploadOne(file)
    setBusy(false)
    input.value = ''
    if (!r.ok) return setErr(r.message)
    ctx.addImage(r.image)
    onPick(r.image.id)
    ref.current?.close()
  }

  return (
    <>
      <button type="button" className="adm-btn adm-btn--small" onClick={() => ref.current?.showModal()}>
        {label}
      </button>
      <dialog ref={ref} className="adm-dialog">
        <div className="adm-dialog__head">
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={ctx.t.searchPlaceholder} aria-label={ctx.t.search} />
          <label className="adm-btn adm-btn--small adm-btn--primary" aria-disabled={busy || undefined}>
            {busy ? ctx.t.uploading : ctx.t.uploadOne}
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden disabled={busy} onChange={(e) => onFile(e.currentTarget)} />
          </label>
          <button type="button" className="adm-btn adm-btn--small" onClick={() => ref.current?.close()}>
            {ctx.t.cancel}
          </button>
        </div>
        {err ? (
          <p className="adm-error" role="alert">
            {ctx.t.upload_failed} {err}
          </p>
        ) : null}
        <div className="adm-grid">
          {list.map((img) => (
            <button
              type="button"
              key={img.id}
              className="adm-grid__item"
              onClick={() => {
                onPick(img.id)
                ref.current?.close()
              }}
            >
              <Thumb img={img} />
              <span>{img.path.split('/').pop()}</span>
            </button>
          ))}
          {!list.length ? <p>{ctx.t.noResults}</p> : null}
        </div>
      </dialog>
    </>
  )
}

/** Searchable select for relationships: chips for the chosen items (ordered), a filter, and matches to add. */
function Picker<T extends { label: string }>({
  ctx,
  all,
  chosen,
  keyOf,
  onChange,
  max,
  id,
}: {
  ctx: Ctx
  all: T[]
  chosen: T[]
  keyOf: (o: T) => string
  onChange: (next: T[]) => void
  max?: number
  id: string
}) {
  const [q, setQ] = useState('')
  const chosenKeys = new Set(chosen.map(keyOf))
  const matches = all.filter((o) => !chosenKeys.has(keyOf(o)) && (!q || o.label.toLowerCase().includes(q.toLowerCase()))).slice(0, 8)
  const full = max !== undefined && chosen.length >= max
  return (
    <div className="adm-picker">
      {chosen.length ? (
        <ol className="adm-chips">
          {chosen.map((o, i) => (
            <li key={keyOf(o)}>
              <span>{o.label}</span>
              {chosen.length > 1 ? (
                <>
                  <button type="button" onClick={() => onChange(move(chosen, i, -1))} aria-label={ctx.t.moveUp} disabled={i === 0}>
                    ↑
                  </button>
                  <button type="button" onClick={() => onChange(move(chosen, i, 1))} aria-label={ctx.t.moveDown} disabled={i === chosen.length - 1}>
                    ↓
                  </button>
                </>
              ) : null}
              <button type="button" onClick={() => onChange(chosen.filter((_, j) => j !== i))} aria-label={ctx.t.remove}>
                ×
              </button>
            </li>
          ))}
        </ol>
      ) : null}
      {max === 1 && full ? null : (
        <>
          <input id={id} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={ctx.t.searchPlaceholder} disabled={full && max !== 1} />
          {q || !chosen.length ? (
            <ul className="adm-matches">
              {matches.map((o) => (
                <li key={keyOf(o)}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange(max === 1 ? [o] : [...chosen, o])
                      setQ('')
                    }}
                    disabled={full}
                  >
                    + {o.label}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
    </div>
  )
}

function Markdown({ value, onChange, ctx, id }: { value: string; onChange: (v: string) => void; ctx: Ctx; id: string }) {
  const [html, setHtml] = useState<string | null>(null)
  return (
    <div className="adm-md">
      <div className="adm-md__bar">
        <button type="button" className="adm-btn adm-btn--small" aria-pressed={html === null} onClick={() => setHtml(null)}>
          {ctx.t.edit_md}
        </button>
        <button type="button" className="adm-btn adm-btn--small" aria-pressed={html !== null} onClick={async () => setHtml(await ctx.preview(value))}>
          {ctx.t.preview}
        </button>
      </div>
      {html === null ? (
        <textarea id={id} value={value} onChange={(e) => onChange(e.target.value)} rows={Math.min(30, Math.max(8, value.split('\n').length + 2))} />
      ) : (
        <div className="adm-md__preview prose" dangerouslySetInnerHTML={{ __html: html }} />
      )}
      <p className="adm-help">{ctx.t.markdownHelp}</p>
    </div>
  )
}

/** One field (recursive for lists, groups and blocks). `path` is the error key, e.g. "es.title". */
function FieldView({ f, value, onChange, path, ctx, sibling }: { f: Field; value: unknown; onChange: (v: unknown) => void; path: string; ctx: Ctx; sibling: Rec }) {
  const id = useId()
  const label = lab(f.label, ctx.ui)
  const invalid = Boolean(ctx.errors[path])
  const common = { id, 'aria-invalid': invalid || undefined }
  const str = value === null || value === undefined ? '' : String(value)
  let control: React.ReactNode
  switch (f.kind) {
    case 'text':
    case 'url':
    case 'email':
    case 'date':
    case 'time':
      control = <input {...common} type={f.kind === 'text' ? 'text' : f.kind} value={str} maxLength={'max' in f ? f.max : undefined} onChange={(e) => onChange(e.target.value)} />
      break
    case 'textarea':
      control = <textarea {...common} value={str} rows={3} onChange={(e) => onChange(e.target.value)} />
      break
    case 'slug':
      control = (
        <div className="adm-row">
          <input {...common} type="text" value={str} onChange={(e) => onChange(e.target.value)} pattern="[a-z0-9]+(-[a-z0-9]+)*" />
          <button type="button" className="adm-btn adm-btn--small" onClick={() => onChange(slugify(String(sibling[f.from] || '')))}>
            ← {ctx.ui === 'es' ? 'del título' : 'from title'}
          </button>
        </div>
      )
      break
    case 'markdown':
      control = <Markdown id={id} value={str} onChange={onChange} ctx={ctx} />
      break
    case 'number':
      control = (
        <input
          {...common}
          type="number"
          value={str}
          min={f.min}
          max={f.max}
          step={f.step ?? 1}
          onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
        />
      )
      break
    case 'bool':
      return (
        <div className="adm-field adm-field--check">
          <label htmlFor={id}>
            <input id={id} type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} /> {label}
          </label>
          <Err path={path} ctx={ctx} />
        </div>
      )
    case 'select':
      control = (
        <select {...common} value={str} onChange={(e) => onChange(e.target.value || null)}>
          {!f.required ? <option value="">—</option> : null}
          {f.options.map((o) => (
            <option key={o.value} value={o.value}>
              {lab(o.label, ctx.ui)}
            </option>
          ))}
        </select>
      )
      break
    case 'multiselect': {
      const sel = new Set(asArr<string>(value))
      control = (
        <div className="adm-checks" role="group" aria-labelledby={id}>
          {f.options.map((o) => (
            <label key={o.value}>
              <input
                type="checkbox"
                checked={sel.has(o.value)}
                onChange={(e) => onChange(f.options.map((x) => x.value).filter((v) => (v === o.value ? e.target.checked : sel.has(v))))}
              />{' '}
              {lab(o.label, ctx.ui)}
            </label>
          ))}
        </div>
      )
      return (
        <fieldset className="adm-field">
          <legend id={id}>{label}</legend>
          {control}
          <Err path={path} ctx={ctx} />
        </fieldset>
      )
    }
    case 'image': {
      const img = ctx.options.images.find((i) => i.id === value)
      control = (
        <div className="adm-row">
          <Thumb img={img} />
          <span className="adm-muted">{img ? img.path : ctx.t.noImage}</span>
          <ImagePicker ctx={ctx} onPick={onChange} label={ctx.t.chooseImage} />
          {img ? (
            <button type="button" className="adm-btn adm-btn--small" onClick={() => onChange(null)}>
              {ctx.t.remove}
            </button>
          ) : null}
        </div>
      )
      break
    }
    case 'images': {
      const ids = asArr<number>(value)
      control = (
        <div>
          <ol className="adm-gallery">
            {ids.map((iid, i) => (
              <li key={`${iid}-${i}`}>
                <Thumb img={ctx.options.images.find((x) => x.id === iid)} />
                <div className="adm-row">
                  <button type="button" onClick={() => onChange(move(ids, i, -1))} aria-label={ctx.t.moveUp}>
                    ↑
                  </button>
                  <button type="button" onClick={() => onChange(move(ids, i, 1))} aria-label={ctx.t.moveDown}>
                    ↓
                  </button>
                  <button type="button" onClick={() => onChange(ids.filter((_, j) => j !== i))} aria-label={ctx.t.remove}>
                    ×
                  </button>
                </div>
              </li>
            ))}
          </ol>
          {f.max === undefined || ids.length < f.max ? <ImagePicker ctx={ctx} onPick={(nid) => onChange([...ids, nid])} label={`+ ${ctx.t.chooseImage}`} /> : null}
        </div>
      )
      break
    }
    case 'ref':
    case 'refs': {
      const all = ctx.options.refs[f.target] || []
      const ids = f.kind === 'ref' ? (typeof value === 'number' ? [value] : []) : asArr<number>(value)
      const chosen = ids.map((i) => all.find((o) => o.id === i) || { id: i, label: `#${i}` })
      control = (
        <Picker<RefOpt>
          id={id}
          ctx={ctx}
          all={all}
          chosen={chosen}
          keyOf={(o) => String(o.id)}
          max={f.kind === 'ref' ? 1 : f.max}
          onChange={(next) => onChange(f.kind === 'ref' ? (next[0]?.id ?? null) : next.map((o) => o.id))}
        />
      )
      break
    }
    case 'trips':
    case 'trip': {
      const all = ctx.options.trips
      const key = (o: { type: string; id: number }) => `${o.type}:${o.id}`
      const refs =
        f.kind === 'trips'
          ? asArr<{ type: TripOpt['type']; id: number }>(value)
          : value && typeof value === 'object'
            ? [{ type: ({ tours: 'tour', cruises: 'cruise', excursions: 'excursion' } as const)[(value as { relationTo: 'tours' }).relationTo], id: (value as { value: number }).value }]
            : []
      const chosen = refs.map((r) => all.find((o) => key(o) === key(r)) || { ...r, label: key(r) })
      control = (
        <Picker<TripOpt>
          id={id}
          ctx={ctx}
          all={all}
          chosen={chosen}
          keyOf={key}
          max={f.kind === 'trip' ? 1 : f.max}
          onChange={(next) =>
            onChange(
              f.kind === 'trips'
                ? next.map((o) => ({ type: o.type, id: o.id }))
                : next[0]
                  ? { relationTo: ({ tour: 'tours', cruise: 'cruises', excursion: 'excursions' } as const)[next[0].type], value: next[0].id }
                  : null,
            )
          }
        />
      )
      break
    }
    case 'strings': {
      const items = asArr<string>(value)
      control = (
        <div className="adm-list">
          {items.map((s, i) => (
            <div className="adm-row" key={i}>
              <input type="text" value={s} aria-label={`${label} ${i + 1}`} onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))} />
              <button type="button" onClick={() => onChange(move(items, i, -1))} aria-label={ctx.t.moveUp}>
                ↑
              </button>
              <button type="button" onClick={() => onChange(move(items, i, 1))} aria-label={ctx.t.moveDown}>
                ↓
              </button>
              <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label={ctx.t.remove}>
                ×
              </button>
            </div>
          ))}
          <button type="button" className="adm-btn adm-btn--small" onClick={() => onChange([...items, ''])} disabled={f.max !== undefined && items.length >= f.max}>
            + {ctx.t.addRow}
          </button>
        </div>
      )
      break
    }
    case 'list':
    case 'blocks':
      return <ListField f={f} value={value} onChange={onChange} path={path} ctx={ctx} label={label} />
    case 'group': {
      const g = (value && typeof value === 'object' ? value : {}) as Rec
      return (
        <fieldset className="adm-field adm-field--wide adm-group">
          <legend>{label}</legend>
          {f.fields.map((sf) => (
            <FieldView key={sf.name} f={sf} value={g[sf.name]} sibling={g} path={`${path}.${sf.name}`} ctx={ctx} onChange={(v) => onChange({ ...g, [sf.name]: v })} />
          ))}
        </fieldset>
      )
    }
    case 'readonly':
      control = <output id={id}>{ctx.options.readonly?.[f.name] || '—'}</output>
      break
    case 'jsonld':
      control = <JsonLdInput id={id} value={str} onChange={onChange} ctx={ctx} invalid={invalid} />
      break
  }
  return (
    <div className={`adm-field${f.kind === 'markdown' || f.kind === 'strings' || f.kind === 'images' || f.kind === 'jsonld' ? ' adm-field--wide' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {control}
      {f.kind === 'text' || f.kind === 'textarea' ? <Counter name={f.name} value={str} max={f.max} ui={ctx.ui} /> : null}
      {'help' in f && f.help ? <p className="adm-help">{lab(f.help, ctx.ui)}</p> : null}
      <Err path={path} ctx={ctx} />
    </div>
  )
}

/** Live character count; SEO fields also show the length search engines display well. */
function Counter({ name, value, max, ui }: { name: string; value: string; max?: number; ui: Lang }) {
  const range = SEO_RANGES[name]
  if (!range && !max) return null
  const n = Array.from(value).length
  const [lo, hi] = range ?? [0, max as number]
  const tone = !n ? '' : n < lo || n > hi ? ' is-warn' : ' is-ok'
  return (
    <p className={`adm-count${tone}`}>
      {range ? `${n} ${ui === 'es' ? 'caracteres · ideal' : 'characters · ideal'} ${lo}–${hi}` : `${n} / ${max}`}
    </p>
  )
}

const isBlank = (v: unknown): boolean =>
  v === null || v === undefined || v === '' || v === false || (Array.isArray(v) && v.every(isBlank)) || (typeof v === 'object' && !Array.isArray(v) && Object.entries(v as Rec).every(([k, x]) => k === 'blockType' || isBlank(x)))

/** One-line summary of a list row: its first one or two filled text values. */
function rowSummary(fields: Field[], r: Rec): string {
  const parts: string[] = []
  for (const sf of fields) {
    if (parts.length >= 2) break
    if (!['text', 'textarea', 'date', 'time', 'url'].includes(sf.kind)) continue
    const v = String(r[sf.name] ?? '').trim()
    if (v) parts.push(v)
  }
  const s = parts.join(' · ')
  return s.length > 110 ? s.slice(0, 109) + '…' : s
}

/** A list row that folds to one line (title, summary, move and remove buttons). */
function RowItem({ title, summary, startOpen, hasError, tools, children }: { title: string; summary: string; startOpen: boolean; hasError: boolean; tools: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(startOpen)
  return (
    <details className={`adm-item${hasError ? ' has-error' : ''}`} open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span className="adm-item__title">{title}</span>
        {summary ? <span className="adm-item__summary">{summary}</span> : null}
        {/* Buttons sit in the summary; stop their clicks from folding the row. */}
        <span className="adm-item__tools" onClick={(e) => e.preventDefault()}>
          {tools}
        </span>
      </summary>
      <div className="adm-item__body">{children}</div>
    </details>
  )
}

/** Repeating rows (list) or page-builder blocks; rows start folded unless empty or invalid. */
function ListField({ f, value, onChange, path, ctx, label }: { f: Extract<Field, { kind: 'list' | 'blocks' }>; value: unknown; onChange: (v: unknown) => void; path: string; ctx: Ctx; label: string }) {
  const [gen, setGen] = useState(0)
  const [allOpen, setAllOpen] = useState<boolean | null>(null)
  const rows = asArr<Rec>(value)
  const fieldsOf = (r: Rec) => (f.kind === 'list' ? f.fields : (f.blocks[String(r.blockType)]?.fields ?? []))
  const es = ctx.ui === 'es'
  const foldAll = (o: boolean) => {
    setAllOpen(o)
    setGen((g) => g + 1)
  }
  return (
    <fieldset className="adm-field adm-field--wide">
      <legend>
        {label} <span className="adm-muted">({rows.length})</span>
      </legend>
      {rows.length > 2 ? (
        <div className="adm-row adm-fold">
          <button type="button" className="adm-btn adm-btn--small" onClick={() => foldAll(true)}>
            {es ? 'Abrir todo' : 'Open all'}
          </button>
          <button type="button" className="adm-btn adm-btn--small" onClick={() => foldAll(false)}>
            {es ? 'Cerrar todo' : 'Close all'}
          </button>
        </div>
      ) : null}
      <div className="adm-list">
        {rows.map((r, i) => {
          const hasError = Object.keys(ctx.errors).some((k) => k.startsWith(`${path}.${i}.`))
          const title = f.kind === 'blocks' ? lab(f.blocks[String(r.blockType)]?.label ?? { es: String(r.blockType), en: String(r.blockType) }, ctx.ui) : `${i + 1}`
          return (
            <RowItem
              key={`${i}-${gen}`}
              title={title}
              summary={rowSummary(fieldsOf(r), r) || (es ? '(vacío)' : '(empty)')}
              startOpen={hasError || (allOpen ?? isBlank(r))}
              hasError={hasError}
              tools={
                <>
                  <button type="button" onClick={() => onChange(move(rows, i, -1))} aria-label={ctx.t.moveUp} disabled={i === 0}>
                    ↑
                  </button>
                  <button type="button" onClick={() => onChange(move(rows, i, 1))} aria-label={ctx.t.moveDown} disabled={i === rows.length - 1}>
                    ↓
                  </button>
                  <button type="button" onClick={() => onChange(rows.filter((_, j) => j !== i))} aria-label={ctx.t.remove}>
                    ×
                  </button>
                </>
              }
            >
              {fieldsOf(r).map((sf) => (
                <FieldView
                  key={sf.name}
                  f={sf}
                  value={r[sf.name]}
                  sibling={r}
                  path={`${path}.${i}.${sf.name}`}
                  ctx={ctx}
                  onChange={(v) => onChange(rows.map((x, j) => (j === i ? { ...x, [sf.name]: v } : x)))}
                />
              ))}
            </RowItem>
          )
        })}
      </div>
      {f.kind === 'list' ? (
        <button type="button" className="adm-btn adm-btn--small" onClick={() => onChange([...rows, emptyRow(f.fields)])} disabled={f.max !== undefined && rows.length >= f.max}>
          + {ctx.t.addRow}
        </button>
      ) : (
        <div className="adm-row">
          {Object.entries(f.blocks).map(([type, b]) => (
            <button type="button" key={type} className="adm-btn adm-btn--small" onClick={() => onChange([...rows, { blockType: type, ...emptyRow(b.fields) }])}>
              + {lab(b.label, ctx.ui)}
            </button>
          ))}
        </div>
      )}
      <Err path={path} ctx={ctx} />
    </fieldset>
  )
}

/** JSON-LD box: monospace, checked as you type, with a button that tidies the JSON. */
function JsonLdInput({ id, value, onChange, ctx, invalid }: { id: string; value: string; onChange: (v: unknown) => void; ctx: Ctx; invalid: boolean }) {
  const parsed = parseJsonLd(value)
  const nodes = parsed.nodes ?? []
  const es = ctx.ui === 'es'
  const types = nodes.map((n) => String(n['@type'] ?? '?')).join(', ')
  const tidy = () => {
    if (!nodes.length) return
    onChange(JSON.stringify(nodes.length === 1 ? nodes[0] : nodes, null, 2))
  }
  return (
    <>
      <textarea
        id={id}
        className="adm-code"
        aria-invalid={invalid || Boolean(parsed.error) || undefined}
        value={value}
        rows={value ? Math.min(24, Math.max(6, value.split('\n').length + 1)) : 4}
        spellCheck={false}
        placeholder={'{\n  "@context": "https://schema.org",\n  "@type": "…"\n}'}
        onChange={(e) => onChange(e.target.value)}
      />
      <div className="adm-row adm-jsonld-bar">
        <span className={parsed.error ? 'adm-jsonld-bad' : 'adm-jsonld-ok'} role="status">
          {parsed.error
            ? `${ctx.t.invalidJson} ${parsed.error}`
            : nodes.length
              ? es
                ? `✓ JSON-LD válido · ${nodes.length} ${nodes.length === 1 ? 'elemento' : 'elementos'} (${types})`
                : `✓ Valid JSON-LD · ${nodes.length} item${nodes.length === 1 ? '' : 's'} (${types})`
              : es
                ? 'Vacío: no se añade nada.'
                : 'Empty: nothing is added.'}
        </span>
        <button type="button" className="adm-btn adm-btn--small" onClick={tidy} disabled={!nodes.length}>
          {es ? 'Ordenar JSON' : 'Tidy JSON'}
        </button>
        <a className="adm-btn adm-btn--small" href="https://validator.schema.org/" target="_blank" rel="noopener">
          {es ? 'Validador ↗' : 'Validator ↗'}
        </a>
      </div>
      <p className="adm-help">{ctx.t.jsonldHelp}</p>
    </>
  )
}

const clip = (t: string, n: number) => (Array.from(t).length <= n ? t : Array.from(t).slice(0, n - 1).join('').replace(/\s+\S*$/, '') + '…')

/** How the page may look in Google: title, address and description for one language. */
function SerpPreview({ rec, url, host, ui }: { rec: Rec; url: string | null; host: string; ui: Lang }) {
  const es = ui === 'es'
  const name = String(rec.title || rec.name || '').trim()
  const meta = String(rec.seo_meta_title || '').trim()
  const title = meta || (name ? `${name} · Hola Egipto` : '')
  const desc = String(rec.seo_meta_description || rec.excerpt || rec.intro || '').trim()
  const slug = String(rec.slug || '').trim()
  const path = url && slug ? url.replace('__slug__', slug) : ''
  const crumbs = path.split('/').filter(Boolean)
  return (
    <div className="adm-serp" aria-label={es ? 'Vista previa en Google' : 'Google preview'}>
      <p className="adm-serp__url">{[host, ...crumbs].join(' › ')}</p>
      <p className="adm-serp__title">{title ? clip(title, 62) : es ? 'Sin título' : 'No title'}</p>
      <p className="adm-serp__desc">{desc ? clip(desc, 160) : es ? 'Sin descripción: Google elegirá un texto de la página.' : 'No description: Google will pick text from the page.'}</p>
      {!meta && name ? <p className="adm-help">{es ? 'Sin meta título propio: se usa el título automático.' : 'No meta title of its own: the automatic title is used.'}</p> : null}
    </div>
  )
}

/** Quick SEO checks for one language. */
function SeoChecks({ rec, main, has, ui }: { rec: Rec; main: Rec; has: (name: string) => boolean; ui: Lang }) {
  const es = ui === 'es'
  const len = (v: unknown) => Array.from(String(v ?? '').trim()).length
  const items: { ok: boolean; text: string }[] = []
  if ('available' in rec) items.push({ ok: Boolean(rec.available), text: rec.available ? (es ? 'Publicado en este idioma' : 'Published in this language') : es ? 'No publicado en este idioma: Google no lo verá' : 'Not published in this language: Google won’t see it' })
  items.push({ ok: Boolean(String(rec.slug || '').trim()), text: es ? 'Slug (dirección de la página)' : 'Slug (page address)' })
  if (has('seo_meta_title')) {
    const n = len(rec.seo_meta_title)
    items.push({ ok: n >= 30 && n <= 60, text: n ? (es ? `Meta título: ${n} caracteres (ideal 30–60)` : `Meta title: ${n} characters (ideal 30–60)`) : es ? 'Meta título vacío (se usa el automático)' : 'Meta title empty (the automatic one is used)' })
  }
  if (has('seo_meta_description')) {
    const n = len(rec.seo_meta_description)
    items.push({ ok: n >= 70 && n <= 160, text: n ? (es ? `Meta descripción: ${n} caracteres (ideal 70–160)` : `Meta description: ${n} characters (ideal 70–160)`) : es ? 'Meta descripción vacía (se usa el extracto)' : 'Meta description empty (the excerpt is used)' })
  }
  if (has('seo_og_image_id') || has('featured_image_id') || has('hero_id')) {
    const img = main.seo_og_image_id || main.featured_image_id || main.hero_id
    items.push({ ok: Boolean(img), text: es ? 'Imagen para compartir (OG o destacada)' : 'Share image (OG or featured)' })
  }
  const schema = String(rec.seo_schema ?? '').trim()
  if (schema) {
    const bad = parseJsonLd(schema).error
    items.push({ ok: !bad, text: bad ? (es ? 'Schema propio con errores' : 'Own schema has errors') : es ? 'Schema propio válido' : 'Own schema is valid' })
  }
  const done = items.filter((x) => x.ok).length
  return (
    <div className="adm-checklist">
      <p className="adm-checklist__head">{es ? `${done} de ${items.length} listos` : `${done} of ${items.length} done`}</p>
      <ul>
        {items.map((x) => (
          <li key={x.text} className={x.ok ? 'is-ok' : 'is-warn'}>
            <span aria-hidden="true">{x.ok ? '✓' : '!'}</span> {x.text}
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * The generic editor (contracts §18). With `sectioned`, the form is split into tabs (General, Content,
 * Photos, Itinerary, Prices & booking, Details, SEO) under a sticky bar with the language switch and Save;
 * otherwise shared fields, then ES / EN tabs. The whole document is posted as JSON in one hidden field;
 * the server action validates it with zod and saves.
 */
export function DocForm({
  spec,
  initial,
  options,
  action,
  preview,
  t,
  ui,
  submitLabel,
  sectioned,
  urls,
  host,
  initialSection,
}: {
  spec: FormSpec
  initial: FormDoc
  options: FormOptions
  action: (prev: FormState, data: FormData) => Promise<FormState>
  preview: (md: string) => Promise<string>
  t: Dict
  ui: Lang
  submitLabel?: string
  /** Split the form into section tabs (entity editors). */
  sectioned?: boolean
  /** Public path per language with "__slug__" in place of the slug, for the Google preview. */
  urls?: { es: string | null; en: string | null }
  host?: string
  /** Section to open first (from `?tab=` in the address). */
  initialSection?: string
}) {
  const [doc, setDoc] = useState<FormDoc>(initial)
  const [tab, setTab] = useState<Lang>('es')
  const [state, formAction, pending] = useActionState(action, {} as FormState)
  const errors = useMemo(() => state.errors || {}, [state.errors])
  const [uploaded, setUploaded] = useState<ImageOpt[]>([])
  const allOptions = useMemo(() => (uploaded.length ? { ...options, images: [...uploaded, ...options.images] } : options), [options, uploaded])
  const ctx: Ctx = { ui, t, options: allOptions, errors, preview, addImage: (img) => setUploaded((u) => [img, ...u]) }
  const errIn = (prefix: string) => Object.keys(errors).some((k) => k.startsWith(prefix + '.'))

  const secMap = useMemo(() => sectionMap(spec), [spec])
  const [sec, setSec] = useState<Sec>(() => (SECTIONS.some((x) => x.id === initialSection) ? (initialSection as Sec) : 'general'))
  const docJson = JSON.stringify(doc)
  const [saved, setSaved] = useState(() => JSON.stringify(initial))
  const dirty = docJson !== saved
  // After a save the server sends the stored version: show it and count it as saved.
  const [seenInitial, setSeenInitial] = useState(initial)
  if (initial !== seenInitial) {
    setSeenInitial(initial)
    setDoc(initial)
    setSaved(JSON.stringify(initial))
  }
  // React to a new save result during render: remember what was saved, or jump to the first error.
  const [seen, setSeen] = useState(state)
  if (state !== seen) {
    setSeen(state)
    if (state.ok) setSaved(docJson)
    const first = Object.keys(state.errors || {})[0]
    if (first && sectioned) {
      setSec(secOfError(first, secMap))
      if (first.startsWith('es.') || first.startsWith('en.')) setTab(first.slice(0, 2) as Lang)
    }
  }
  const openSec = (id: Sec) => {
    setSec(id)
    const u = new URL(window.location.href)
    u.searchParams.set('tab', id)
    u.searchParams.delete('saved')
    window.history.replaceState(window.history.state, '', u)
  }
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const sharedField = (f: FormSpec['shared'][number]) => {
    const bucket = f.join ? 'joins' : 'main'
    const src = doc[bucket] as Rec
    return (
      <FieldView
        key={f.name}
        f={f}
        value={src[f.name]}
        sibling={src}
        path={`${bucket}.${f.name}`}
        ctx={ctx}
        onChange={(v) => setDoc((d) => ({ ...d, [bucket]: { ...(d[bucket] as Rec), [f.name]: v } }))}
      />
    )
  }
  const localField = (f: Field, l: Lang) => (
    <FieldView
      key={f.name}
      f={f}
      value={doc.i18n[l][f.name]}
      sibling={doc.i18n[l]}
      path={`${l}.${f.name}`}
      ctx={ctx}
      onChange={(v) => setDoc((d) => ({ ...d, i18n: { ...d.i18n, [l]: { ...d.i18n[l], [f.name]: v } } }))}
    />
  )
  const flash = state.message ? (
    <p className={state.ok ? 'adm-flash' : 'adm-flash adm-flash--error'} role={state.ok ? 'status' : 'alert'}>
      {state.message}
    </p>
  ) : null
  const saveButton = (
    <button type="submit" className="adm-btn adm-btn--primary" disabled={pending}>
      {pending ? (ui === 'es' ? 'Guardando…' : 'Saving…') : submitLabel || t.save}
    </button>
  )

  if (sectioned) {
    const es = ui === 'es'
    const shared = spec.shared.filter((f) => secOf(f) === sec)
    const local = spec.localized.filter((f) => secOf(f) === sec)
    const present = SECTIONS.filter((s) => spec.shared.some((f) => secOf(f) === s.id) || spec.localized.some((f) => secOf(f) === s.id))
    const errSecs = new Set(Object.keys(errors).map((k) => secOfError(k, secMap)))
    const names = new Set([...spec.shared, ...spec.localized].map((f) => f.name))
    const has = (n: string) => names.has(n)
    const langLabel = (l: Lang) => `${l === 'es' ? t.spanish : t.english} (${l.toUpperCase()})`
    const sharedPanel = shared.length ? (
      <section className="adm-panel" aria-labelledby="sec-shared-h">
        <h2 id="sec-shared-h" className="adm-panel__h">
          {t.shared} <span className="adm-muted">{es ? '· igual en ES y EN' : '· same in ES and EN'}</span>
        </h2>
        <div className="adm-fields">{shared.map(sharedField)}</div>
      </section>
    ) : null
    const localPanel = local.length ? (
      <section className="adm-panel" aria-labelledby="sec-local-h">
        <h2 id="sec-local-h" className="adm-panel__h">
          {langLabel(tab)}
        </h2>
        <div className="adm-fields" lang={tab}>
          {local.map((f) => localField(f, tab))}
        </div>
      </section>
    ) : null
    return (
      <form action={formAction} className="adm-form" noValidate>
        <input type="hidden" name="doc" value={docJson} />
        <input type="hidden" name="tab" value={sec} />
        <div className="adm-bar">
          <div className="adm-sections" role="tablist" aria-label={es ? 'Secciones' : 'Sections'}>
            {present.map((s) => (
              <button key={s.id} type="button" role="tab" aria-selected={sec === s.id} className={errSecs.has(s.id) ? 'has-error' : undefined} onClick={() => openSec(s.id)}>
                {lab(s.label, ui)}
                {errSecs.has(s.id) ? <span aria-label={es ? 'con errores' : 'has errors'}> •</span> : null}
              </button>
            ))}
          </div>
          <div className="adm-bar__end">
            {sec !== 'seo' && local.length ? (
              <div className="adm-seg" role="group" aria-label={t.language}>
                {(['es', 'en'] as const).map((l) => (
                  <button key={l} type="button" aria-pressed={tab === l} className={errIn(l) ? 'has-error' : undefined} onClick={() => setTab(l)}>
                    {l.toUpperCase()}
                  </button>
                ))}
              </div>
            ) : null}
            {dirty ? <span className="adm-dirty">{es ? 'Cambios sin guardar' : 'Unsaved changes'}</span> : null}
            {saveButton}
          </div>
        </div>
        {flash}
        {sec === 'seo' ? (
          <>
            {sharedPanel}
            <div className="adm-seo-cols">
              {(['es', 'en'] as const).map((l) => (
                <section key={l} className="adm-panel adm-seo-col" lang={l} aria-labelledby={`seo-${l}-h`}>
                  <h2 id={`seo-${l}-h`} className="adm-panel__h">
                    {langLabel(l)}
                  </h2>
                  <SerpPreview rec={doc.i18n[l]} url={urls?.[l] ?? null} host={host || 'hola-egipto.com'} ui={ui} />
                  <SeoChecks rec={doc.i18n[l]} main={doc.main as Rec} has={has} ui={ui} />
                  <div className="adm-fields adm-fields--stack">{local.map((f) => localField(f, l))}</div>
                </section>
              ))}
            </div>
          </>
        ) : sec === 'general' ? (
          <>
            {localPanel}
            {sharedPanel}
          </>
        ) : (
          <>
            {sharedPanel}
            {localPanel}
          </>
        )}
      </form>
    )
  }

  return (
    <form action={formAction} className="adm-form" noValidate>
      <input type="hidden" name="doc" value={docJson} />
      {flash}
      {spec.shared.length ? (
        <section className="adm-panel" aria-labelledby="shared-h">
          <h2 id="shared-h">{t.shared}</h2>
          <div className="adm-fields">{spec.shared.map(sharedField)}</div>
        </section>
      ) : null}
      {spec.localized.length ? (
        <section className="adm-panel">
          <div className="adm-tabs" role="tablist" aria-label={t.language}>
            {(['es', 'en'] as const).map((l) => (
              <button key={l} type="button" role="tab" aria-selected={tab === l} className={errIn(l) ? 'has-error' : undefined} onClick={() => setTab(l)}>
                {langLabel2(l, t)}
              </button>
            ))}
          </div>
          {(['es', 'en'] as const).map((l) => (
            <div key={l} role="tabpanel" hidden={tab !== l} className="adm-fields" lang={l}>
              {spec.localized.map((f) => localField(f, l))}
            </div>
          ))}
        </section>
      ) : null}
      <div className="adm-actions">
        {dirty ? <span className="adm-dirty">{ui === 'es' ? 'Cambios sin guardar' : 'Unsaved changes'}</span> : null}
        {saveButton}
      </div>
    </form>
  )
}

const langLabel2 = (l: Lang, t: Dict) => `${l === 'es' ? t.spanish : t.english} (${l.toUpperCase()})`
