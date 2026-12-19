import { Badge } from '../../components/ui/Badge'
import { Icon } from '../../components/ui/Icon'
import { EmptyState, ErrorState, Loading } from '../../components/ui/States'
import { useQuery } from '../../hooks'
import { PersonAPI } from '../../lib/endpoints'
import { ROLE_LABELS } from '../../lib/roles'

const REASONS = {
  promoted: 'ترقية',
  moved: 'نقل',
  graduated: 'تخرج',
  left: 'انصراف',
  year_closed: 'إقفال سنة',
}

const STATUS_LABELS = {
  call: 'تليفون',
  visit: 'زيارة',
  whatsapp: 'واتساب',
  no_answer: 'مفيش رد',
  other: 'أخرى',
}

/**
 * PersonHistory — every assignment the person ever had (active + closed)
 * with the records filed under it. Class amin sees full details for people
 * currently in his class; a plain servant sees a summary only.
 */
export function PersonHistory({ personId }) {
  const { data, loading, error, refetch } = useQuery(
    () => PersonAPI.history(personId),
    [personId],
  )

  if (loading && !data) return <Loading label="جارٍ تحميل السجل التاريخي..." />
  if (error) return <ErrorState error={error} onRetry={refetch} />

  const history = data?.history || []
  const summaryOnly = data?.scope === 'summary'

  return (
    <section className="people__card history">
      <div className="people__card-head">
        <h2 className="people__card-title">السجل التاريخي</h2>
        <span className="muted small">
          {summaryOnly
            ? 'ملخص فقط — الخادم يشوف ملخص الأولاد في فصله الحالي'
            : 'كل سنة/فصل اتعيّن فيه الشخص وسجلاته محفوظة'}
        </span>
      </div>

      {history.length === 0 ? (
        <EmptyState
          icon="history"
          title="مفيش تعيينات"
          message="لسه مفيش تاريخ خدمة للشخص ده."
        />
      ) : (
        <div className="history__list">
          {history.map((entry) => (
            <article key={entry.assignment_id} className="history__item">
              <header className="history__head">
                <div className="history__title">
                  <Icon name="history" size={16} />
                  <strong>{entry.class_name || 'بدون فصل'}</strong>
                  <span className="muted small">
                    {ROLE_LABELS[entry.role_name] || entry.role_name}
                  </span>
                </div>
                <div className="history__badges">
                  <Badge kind="navy">
                    {entry.service_year?.name || 'بدون سنة خدمية'}
                  </Badge>
                  <Badge kind={entry.is_active ? 'green' : 'neutral'}>
                    {entry.is_active ? 'نشط' : 'منتهي'}
                  </Badge>
                  {entry.end_reason && (
                    <Badge kind="gold">
                      {REASONS[entry.end_reason] || entry.end_reason}
                    </Badge>
                  )}
                </div>
              </header>

              <div className="history__dates muted xsmall">
                {entry.ended_at
                  ? `اتقفل في ${entry.ended_at}`
                  : entry.started_at
                    ? `بدأ في ${String(entry.started_at).slice(0, 10)}`
                    : ''}
              </div>

              <div className="history__summary">
                <span>حضور: {entry.summary?.attendance_days ?? 0}</span>
                <span>افتقاد: {entry.summary?.follow_ups ?? 0}</span>
                <span>متابعة خدام: {entry.summary?.checks ?? 0}</span>
                <span>تسميع: {entry.summary?.tasks ?? 0}</span>
              </div>

              {!summaryOnly && entry.records && (
                <div className="history__records">
                  {entry.records.attendance?.length > 0 && (
                    <details open={entry.is_active}>
                      <summary>الحضور ({entry.records.attendance.length})</summary>
                      <div className="history__tags">
                        {entry.records.attendance.map((row) => (
                          <span key={row.id} className="history__tag">
                            {row.date}
                            {row.liturgy ? ' · قداس' : ''}
                          </span>
                        ))}
                      </div>
                    </details>
                  )}
                  {entry.records.checks?.length > 0 && (
                    <details>
                      <summary>
                        متابعة الخدام ({entry.records.checks.length})
                      </summary>
                      <div className="history__tags">
                        {entry.records.checks.map((row) => (
                          <span key={row.id} className="history__tag">
                            {row.date}
                            {row.attend ? ' · حضور' : ''}
                            {row.prepare ? ' · تحضير' : ''}
                            {row.liturgy ? ' · قداس' : ''}
                            {row.follow ? ' · افتقاد' : ''}
                            {row.teachers_meeting ? ' · اجتماع' : ''}
                          </span>
                        ))}
                      </div>
                    </details>
                  )}
                  {entry.records.follow_ups?.length > 0 && (
                    <details>
                      <summary>
                        الافتقاد ({entry.records.follow_ups.length})
                      </summary>
                      <ul className="history__followups">
                        {entry.records.follow_ups.map((row) => (
                          <li key={row.id}>
                            <span className="muted xsmall">{row.date}</span>{' '}
                            <strong>
                              {STATUS_LABELS[row.status] || row.status}
                            </strong>
                            {row.direction === 'by_person' && row.other_name
                              ? ` — مع ${row.other_name}`
                              : row.other_name
                                ? ` — بواسطة ${row.other_name}`
                                : ''}
                            {row.note ? ` — ${row.note}` : ''}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                  {entry.records.tasks?.length > 0 && (
                    <details>
                      <summary>التسميع ({entry.records.tasks.length})</summary>
                      <div className="history__tags">
                        {entry.records.tasks.map((row) => (
                          <span key={row.id} className="history__tag">
                            {row.task_name || 'مهمة'} · {row.date}
                            {row.received ? ' · استلم' : ''}
                          </span>
                        ))}
                      </div>
                    </details>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
