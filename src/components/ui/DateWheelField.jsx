import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from './Icon'

const AR_MONTHS = ['?????','??????','????','?????','????','?????','?????','?????','??????','??????','??????','??????']
const pad = (n) => String(n).padStart(2, '0')
const daysInMonth = (y, m) => new Date(y, m, 0).getDate()
const parse = (value) => {
  const m = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return null
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) }
}
const toISO = ({ year, month, day }) => `${year}-${pad(month)}-${pad(day)}`

function WheelColumn({ label, values, value, onChange, format = (v) => v }) {
  const ref = useRef(null)
  const itemH = 40
  const padY = 80
  // Scroll the selected value into the middle on mount/value change.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const idx = Math.max(0, values.indexOf(value))
    const top = idx * itemH
    if (Math.abs(el.scrollTop - top) > itemH / 2) el.scrollTop = top
  }, [value, values])

  const snap = () => {
    const el = ref.current
    if (!el) return
    const idx = Math.min(values.length - 1, Math.max(0, Math.round(el.scrollTop / itemH)))
    const next = values[idx]
    el.scrollTo({ top: idx * itemH, behavior: 'smooth' })
    if (next !== value) onChange(next)
  }

  return (
    <div className="date-wheel__col">
      <div className="date-wheel__col-label">{label}</div>
      <div className="date-wheel__viewport">
        <div className="date-wheel__window" aria-hidden="true" />
        <div className="date-wheel__fade date-wheel__fade--top" aria-hidden="true" />
        <div className="date-wheel__fade date-wheel__fade--bottom" aria-hidden="true" />
        <div
          ref={ref}
          className="date-wheel__scroller"
          onScroll={(e) => {
            // settle after user stops scrolling
            window.clearTimeout(e.currentTarget._t)
            e.currentTarget._t = window.setTimeout(snap, 90)
          }}
        >
          <div style={{ height: padY }} />
          {values.map((v) => (
            <button
              key={v}
              type="button"
              className={`date-wheel__item${v === value ? ' is-selected' : ''}`}
              style={{ height: itemH }}
              onClick={() => onChange(v)}
            >
              {format(v)}
            </button>
          ))}
          <div style={{ height: padY }} />
        </div>
      </div>
    </div>
  )
}

/**
 * DateWheelField ? mobile-friendly date picker (year/month/day wheels).
 * Value is ISO `YYYY-MM-DD` or ''.
 */
export function DateWheelField({
  id,
  value,
  onChange,
  error,
  minYear = 1950,
  maxYear = new Date().getFullYear(),
  placeholder = '????? ???????',
}) {
  const [open, setOpen] = useState(false)
  const parsed = parse(value)
  const fallback = { year: 2005, month: 1, day: 1 }
  const [draft, setDraft] = useState(parsed || fallback)

  useEffect(() => {
    if (open) setDraft(parse(value) || fallback)
  }, [open, value])

  const years = useMemo(() => {
    const out = []
    for (let y = maxYear; y >= minYear; y -= 1) out.push(y)
    return out
  }, [minYear, maxYear])
  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => i + 1), [])
  const days = useMemo(() => {
    const max = daysInMonth(draft.year, draft.month)
    return Array.from({ length: max }, (_, i) => i + 1)
  }, [draft.year, draft.month])

  const setPart = (key, val) => {
    setDraft((d) => {
      const next = { ...d, [key]: val }
      const max = daysInMonth(next.year, next.month)
      if (next.day > max) next.day = max
      return next
    })
  }

  const display = parsed
    ? `${parsed.day} ${AR_MONTHS[parsed.month - 1]} ${parsed.year}`
    : ''

  const commit = () => {
    onChange?.({ target: { value: toISO(draft) } })
    setOpen(false)
  }

  return (
    <div className={`date-wheel ${error ? 'is-error' : ''}`}>
      <button
        id={id}
        type="button"
        className={`input date-wheel__trigger ${error ? 'is-error' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className={display ? '' : 'date-wheel__placeholder'}>
          {display || placeholder}
        </span>
        <span className="date-wheel__actions">
          {value ? (
            <span
              className="date-wheel__clear"
              role="button"
              tabIndex={0}
              aria-label="??? ???????"
              onClick={(e) => {
                e.stopPropagation()
                onChange?.({ target: { value: '' } })
                setOpen(false)
              }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); onChange?.({ target: { value: '' } }); setOpen(false) } }}
            >
              ?
            </span>
          ) : null}
          <Icon name="calendar" size={16} />
        </span>
      </button>

      {open && (
        <div className="date-wheel__panel">
          <div className="date-wheel__cols">
            <WheelColumn label="?????" values={days} value={Math.min(draft.day, days[days.length - 1])} onChange={(v) => setPart('day', v)} />
            <WheelColumn label="?????" values={months} value={draft.month} onChange={(v) => setPart('month', v)} format={(m) => AR_MONTHS[m - 1]} />
            <WheelColumn label="?????" values={years} value={draft.year} onChange={(v) => setPart('year', v)} />
          </div>
          <div className="date-wheel__footer">
            <button type="button" className="btn btn--sm btn--primary" onClick={commit}>??</button>
            <button type="button" className="btn btn--sm btn--ghost" onClick={() => setOpen(false)}>?????</button>
          </div>
        </div>
      )}
    </div>
  )
}
