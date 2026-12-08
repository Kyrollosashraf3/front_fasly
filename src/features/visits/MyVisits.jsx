import { useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { formatDate, formatTime, formatTimeEnd } from '../../lib/format'
import { useVisitActions, useVisitRequests, useVisits } from './useVisits'

const STATUS = {
  pending: { kind: 'gold', label: 'في الانتظار' },
  approved: { kind: 'green', label: 'اتقبل' },
  rejected: { kind: 'neutral', label: 'اترفض' },
  cancelled: { kind: 'neutral', label: 'اتلغى' },
}

/** A person's own bookings + the dates of his confessions. */
export default function MyVisits({ onBook }) {
  const toast = useToast()
  const { personId } = useAuth()
  const requests = useVisitRequests({ mine: true })
  const visits = useVisits({ personId }, { enabled: Boolean(personId) })
  const { pending, cancel } = useVisitActions()
  const [cancelId, setCancelId] = useState(null)

  const rows = requests.data || []
  const history = (visits.data || []).slice().sort((a, b) =>
    String(b.visitDate).localeCompare(String(a.visitDate)),
  )
  const nextVisit = history.find((row) => row.nextVisitDate)?.nextVisitDate || history[0]?.nextVisitDate

  const doCancel = async () => {
    try {
      await cancel(cancelId)
      toast.success('الطلب اتلغى')
      setCancelId(null)
      requests.refetch()
      visits.refetch()
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <div className="visit-stack">
      {requests.loading && !requests.data ? (
        <SkeletonRows rows={3} cols={3} />
      ) : requests.error ? (
        <ErrorState error={requests.error} onRetry={requests.refetch} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon="calendar"
          title="مفيش حجوزات لسه"
          message="احجز اعترافك من تبويب «احجز اعتراف»."
          action={<Button variant="primary" onClick={onBook}>احجز اعتراف</Button>}
          inline
        />
      ) : (
        <div className="visit-cards">
          {rows.map((row) => {
            const status = STATUS[row.status] || STATUS.pending
            const active = row.status === 'pending' || row.status === 'approved'
            return (
              <article className="visit-card" key={row.id}>
                <div className="visit-card__head">
                  <div>
                    <div className="visit-card__title">{row.personName}</div>
                    <div className="visit-card__sub">عند {row.fatherName}</div>
                  </div>
                  <Badge kind={status.kind}>{status.label}</Badge>
                </div>

                <div className="visit-card__meta">
                  <span>{formatDate(row.visitDate)}</span>
                  <span dir="ltr" className="visit-clock">
                    {formatTime(row.visitTime)} — {formatTimeEnd(row.visitTime, row.minutes)}
                  </span>
                </div>

                {row.origVisitDate && (
                  <div className="visit-note-line">
                    الميعاد اتغير من {formatDate(row.origVisitDate, { withDay: false })}{' '}
                    <span dir="ltr">{formatTime(row.origVisitTime)}</span> إلى{' '}
                    {formatDate(row.visitDate, { withDay: false })}{' '}
                    <span dir="ltr">{formatTime(row.visitTime)}</span>
                  </div>
                )}

                {row.status === 'rejected' && row.rejectReason && (
                  <div className="visit-note-line">سبب الرفض: {row.rejectReason}</div>
                )}

                {active && (
                  <div className="visit-card__actions">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setCancelId(row.id)}
                      disabled={pending === 'cancel'}
                    >
                      إلغاء
                    </Button>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}

      <section className="visit-history">
        <div className="visit-history__head">
          <h3>تواريخ اعترافاتي</h3>
          {nextVisit && (
            <div className="visit-summary">
              ميعادك الجاي المقترح: {formatDate(nextVisit, { withDay: false })}
            </div>
          )}
        </div>
        {!personId ? (
          <div className="muted small">حسابك مش مربوط بشخص، فمفيش تواريخ اعتراف لعرضها.</div>
        ) : visits.loading && !visits.data ? (
          <div className="muted small">جارٍ تحميل التواريخ...</div>
        ) : visits.error ? (
          <div className="muted small">تعذر تحميل تواريخ الاعتراف.</div>
        ) : history.length === 0 ? (
          <div className="muted small">مفيش اعترافات مسجلة ليك لسه.</div>
        ) : (
          <div className="visit-date-chips">
            {history.map((row) => (
              <span className="visit-date-chip" key={row.id}>
                {formatDate(row.visitDate, { withDay: false })}
              </span>
            ))}
          </div>
        )}
      </section>

      {cancelId && (
        <Modal
          size="sm"
          title="إلغاء الحجز"
          onClose={() => setCancelId(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setCancelId(null)}>
                رجوع
              </Button>
              <Button
                variant="solid-danger"
                loading={pending === 'cancel'}
                onClick={doCancel}
              >
                تأكيد الإلغاء
              </Button>
            </>
          }
        >
          <p className="muted">متأكد إنك عايز تلغي الحجز؟ الميعاد هيرجع متاح لباقي الناس.</p>
        </Modal>
      )}
    </div>
  )
}
