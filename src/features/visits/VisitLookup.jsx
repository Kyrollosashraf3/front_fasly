import { useMemo, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { SearchSelect } from '../../components/ui/SearchSelect'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { formatDate } from '../../lib/format'
import RecordVisitDialog from './RecordVisitDialog'
import { usePersonOptions, useVisits } from './useVisits'

/**
 * «كشف» — أبونا يكتب اسم الشخص فيجيب تاريخ اعترافاته كلها، والفواصل بين
 * كل اعتراف والتاني (رسم بسيط بالنِسب)، وكل ملاحظة اتكتبت عنه، مع زرار
 * تسجيل اعتراف جوه نفس الكارت.
 */
export default function VisitLookup() {
  const personOptions = usePersonOptions()
  const [personId, setPersonId] = useState('')
  const [recording, setRecording] = useState(false)
  const visits = useVisits({ personId }, { enabled: Boolean(personId) })

  const personName =
    personOptions.find((option) => option.value === personId)?.label || ''

  const rows = useMemo(
    () =>
      (visits.data || [])
        .slice()
        .sort((a, b) => String(a.visitDate).localeCompare(String(b.visitDate))),
    [visits.data],
  )

  // الفواصل بين الاعترافات (بالأيام) — الرسم بيقاس على أكبر فاصل.
  const gaps = useMemo(() => {
    const out = []
    for (let index = 1; index < rows.length; index += 1) {
      const from = new Date(rows[index - 1].visitDate)
      const to = new Date(rows[index].visitDate)
      const days = Math.round((to - from) / 86400000)
      out.push({
        from: rows[index - 1].visitDate,
        to: rows[index].visitDate,
        days,
      })
    }
    return out
  }, [rows])
  const maxGap = Math.max(1, ...gaps.map((gap) => gap.days))
  const avgGap = gaps.length
    ? Math.round(gaps.reduce((sum, gap) => sum + gap.days, 0) / gaps.length)
    : null
  const notes = rows.filter((row) => row.note)

  return (
    <div className="visit-stack">
      <div className="visit-filters">
        <SearchSelect
          value={personId}
          onChange={setPersonId}
          options={personOptions}
          placeholder="اكتب اسم الشخص لعمل كشف..."
          className="visit-filter"
        />
        {personId && (
          <Button
            variant="primary"
            icon="＋"
            onClick={() => setRecording(true)}
          >
            تسجيل اعتراف
          </Button>
        )}
      </div>

      {!personId ? (
        <EmptyState
          icon="search"
          title="اختار شخص لعمل كشف"
          message="اكتب اسم الشخص، وهتلاقي تاريخ اعترافاته والفواصل بينها وملاحظاته."
          inline
        />
      ) : visits.loading && !visits.data ? (
        <SkeletonRows rows={4} cols={3} />
      ) : visits.error ? (
        <ErrorState error={visits.error} onRetry={visits.refetch} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon="calendar"
          title="مفيش اعترافات مسجلة"
          message={`مفيش اعترافات مسجلة لـ${personName || 'الشخص'} لسه.`}
          action={
            <Button variant="primary" onClick={() => setRecording(true)}>
              تسجيل اعتراف
            </Button>
          }
          inline
        />
      ) : (
        <div className="visit-stack">
          <div className="visit-panel">
            <div className="visit-panel__head">
              <h3>{personName}</h3>
              <span className="muted small">
                {rows.length} اعتراف · آخر مرة{' '}
                {formatDate(rows[rows.length - 1].visitDate, { withDay: false })}
                {avgGap != null ? ` · متوسط الفاصل ${avgGap} يوم` : ''}
              </span>
            </div>

            <div className="visit-lookup__dates">
              {rows.map((row) => (
                <span className="visit-date-chip" key={row.id}>
                  {formatDate(row.visitDate, { withDay: false })}
                </span>
              ))}
            </div>

            {gaps.length > 0 && (
              <div className="visit-gaps">
                <h4>الفترات بين الاعترافات</h4>
                <ul className="visit-gaps__list">
                  {gaps.map((gap, index) => (
                    <li key={`${gap.from}-${gap.to}-${index}`}>
                      <span className="visit-gaps__label">
                        {formatDate(gap.from, { withDay: false })} →{' '}
                        {formatDate(gap.to, { withDay: false })}
                      </span>
                      <span className="visit-gaps__bar">
                        <span
                          className="visit-gaps__fill"
                          style={{ width: `${Math.max(4, (gap.days / maxGap) * 100)}%` }}
                        />
                      </span>
                      <span className="visit-gaps__days" dir="ltr">
                        {gap.days} يوم
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="visit-panel">
            <div className="visit-panel__head">
              <h3>الملاحظات ({notes.length})</h3>
              <Button variant="primary" size="sm" onClick={() => setRecording(true)}>
                تسجيل اعتراف
              </Button>
            </div>
            {notes.length === 0 ? (
              <p className="muted small">مفيش ملاحظات مكتوبة عنه.</p>
            ) : (
              <ul className="visit-history__list">
                {notes.map((row) => (
                  <li key={row.id}>
                    <span className="visit-who">{formatDate(row.visitDate)}</span>
                    <span className="small">{row.note}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {recording && (
        <RecordVisitDialog
          preset={{ personId: Number(personId), personName }}
          onClose={() => setRecording(false)}
          onSaved={visits.refetch}
        />
      )}
    </div>
  )
}
