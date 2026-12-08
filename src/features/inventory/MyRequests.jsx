import { useState } from 'react'
import { useToast } from '../../context/ToastContext'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { formatDate, formatDateTime, qtyWithUnit } from '../../lib/format'
import { useInvRequestActions, useInvRequests } from './useInventory'

const STATUS = {
  pending: { kind: 'gold', label: 'في الانتظار' },
  approved: { kind: 'green', label: 'اتقبل' },
  rejected: { kind: 'neutral', label: 'اترفض' },
  cancelled: { kind: 'neutral', label: 'اتلغى' },
  completed: { kind: 'blue', label: 'اتسلّم' },
}

/** «طلباتي» — what this login asked the store for. */
export default function MyRequests() {
  const toast = useToast()
  const requests = useInvRequests({ mine: true })
  const { pending, cancel } = useInvRequestActions()
  const [cancelId, setCancelId] = useState(null)

  const rows = requests.data || []

  const doCancel = async () => {
    try {
      await cancel(cancelId)
      toast.success('الطلب اتلغى')
      setCancelId(null)
      requests.refetch()
    } catch (err) {
      toast.error(err)
    }
  }

  const cancellable = (row) =>
    (row.status === 'pending' || row.status === 'approved') &&
    row.lines.every((line) => line.qtyIssued === 0)

  return (
    <div className="inv-stack">
      {requests.loading && !requests.data ? (
        <SkeletonRows rows={4} cols={3} />
      ) : requests.error ? (
        <ErrorState error={requests.error} onRetry={requests.refetch} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon="inbox"
          title="مفيش طلبات لسه"
          message="اطلب من تبويب «الوسائل المتاحة»."
          inline
        />
      ) : (
        <div className="inv-cards">
          {rows.map((row) => {
            const chip = STATUS[row.status] || STATUS.pending
            return (
              <article className="inv-card" key={row.id}>
                <div className="inv-card__head">
                  <div>
                    <div className="inv-card__title">طلب #{row.id}</div>
                    <div className="inv-card__sub">
                      {formatDateTime(row.requestedAt)}
                      {row.className ? ` · ${row.className}` : ''}
                    </div>
                  </div>
                  <Badge kind={chip.kind}>{chip.label}</Badge>
                </div>

                <ul className="inv-lines">
                  {row.lines.map((line) => (
                    <li key={line.lineId}>
                      <span>{line.itemName}</span>
                      <span dir="ltr" className="inv-lines__qty">
                        {qtyWithUnit(line.qtyRequested, line.unit)}
                      </span>
                      {line.qtyApproved != null && line.qtyApproved < line.qtyRequested && (
                        <span className="inv-lines__note">
                          اتقبل منه {line.qtyApproved} من {line.qtyRequested}
                        </span>
                      )}
                      {line.qtyIssued > 0 && (
                        <span className="inv-lines__note">
                          اتسلّم {qtyWithUnit(line.qtyIssued, line.unit)}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>

                <div className="inv-card__meta">
                  {row.neededDate && <span>محتاجه: {formatDate(row.neededDate, { withDay: false })}</span>}
                  {row.purpose && <span className="truncate">{row.purpose}</span>}
                </div>

                {row.status === 'rejected' && row.rejectReason && (
                  <div className="inv-note-line">سبب الرفض: {row.rejectReason}</div>
                )}

                {cancellable(row) && (
                  <div className="inv-card__actions">
                    <Button variant="secondary" size="sm" onClick={() => setCancelId(row.id)}>
                      إلغاء الطلب
                    </Button>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}

      {cancelId && (
        <Modal
          size="sm"
          title="إلغاء الطلب"
          onClose={() => setCancelId(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setCancelId(null)}>
                رجوع
              </Button>
              <Button variant="solid-danger" loading={pending === 'cancel'} onClick={doCancel}>
                تأكيد الإلغاء
              </Button>
            </>
          }
        >
          <p className="muted">متأكد؟ الكميات المحجوزة هترجع للمخزن.</p>
        </Modal>
      )}
    </div>
  )
}
