import { Badge } from '../../components/ui/Badge'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { formatDate, overdueText, qtyWithUnit } from '../../lib/format'
import { useInvOutstanding } from './useInventory'

/** «عهدتي» — returnable items handed to me that are still out. */
export default function MyHoldings() {
  const outstanding = useInvOutstanding({ mine: true })
  const rows = outstanding.data || []

  if (outstanding.loading && !outstanding.data) return <SkeletonRows rows={4} cols={4} />
  if (outstanding.error) return <ErrorState error={outstanding.error} onRetry={outstanding.refetch} />

  if (!rows.length) {
    return (
      <EmptyState
        icon="clipboard"
        title="مفيش عهدة عندك"
        message="مفيش حاجة اتسلّمت لك ولسه ما رجعتش."
        inline
      />
    )
  }

  return (
    <div className="inv-cards">
      {rows.map((row) => (
        <article className="inv-card" key={`${row.issueId}-${row.itemId}`}>
          <div className="inv-card__head">
            <div>
              <div className="inv-card__title">{row.itemName}</div>
              <div className="inv-card__sub">اتسلّمت {formatDate(row.issuedAt, { withDay: false })}</div>
            </div>
            {row.isOverdue && <Badge kind="gold">متأخر</Badge>}
          </div>

          <div className="inv-card__meta">
            <span>
              المتبقي: <span dir="ltr">{qtyWithUnit(row.remaining, row.unit)}</span>
            </span>
            {row.expectedReturnDate && (
              <span>الرجوع المتوقع: {formatDate(row.expectedReturnDate, { withDay: false })}</span>
            )}
            <span className="muted small">
              <span dir="ltr">{row.daysOut}</span> يوم
            </span>
          </div>

          {row.isOverdue && (
            <div className="inv-note-line">{overdueText(row.daysOut)}</div>
          )}
        </article>
      ))}
    </div>
  )
}
