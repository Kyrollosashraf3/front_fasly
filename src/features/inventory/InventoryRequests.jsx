import { useMemo, useState } from 'react'
import { useToast } from '../../context/ToastContext'
import { Badge } from '../../components/ui/Badge'
import { Button, IconButton } from '../../components/ui/Button'
import { Field, Input, Textarea } from '../../components/ui/Field'
import { Icon } from '../../components/ui/Icon'
import { Modal } from '../../components/ui/Modal'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { Tabs, Toolbar } from '../../components/ui/Toolbar'
import { formatDate, formatDateTime, qtyWithUnit } from '../../lib/format'
import { normalizeSearch } from '../../lib/search'
import { useInvItems, useInvRequestActions, useInvRequests } from './useInventory'

const STATUS = {
  pending: { kind: 'gold', label: 'في الانتظار' },
  approved: { kind: 'green', label: 'اتقبل' },
  rejected: { kind: 'neutral', label: 'اترفض' },
  cancelled: { kind: 'neutral', label: 'اتلغى' },
  completed: { kind: 'blue', label: 'اتسلّم' },
}

/** «الطلبات» — the storekeeper answers and hands over. */
export default function InventoryRequests({ onIssue }) {
  const toast = useToast()
  const [status, setStatus] = useState('pending')
  const [date, setDate] = useState('')
  const [search, setSearch] = useState('')
  const [approving, setApproving] = useState(null)
  const [rejecting, setRejecting] = useState(null)
  const [reason, setReason] = useState('')
  const [closing, setClosing] = useState(null)

  const requests = useInvRequests({
    status: status === 'all' ? '' : status,
    dateFrom: date,
    dateTo: date,
  })
  const items = useInvItems({})
  const { pending, approve, reject, close } = useInvRequestActions()

  const itemById = useMemo(
    () => new Map((items.data || []).map((item) => [item.id, item])),
    [items.data],
  )

  const rows = useMemo(() => {
    const query = normalizeSearch(search)
    return (requests.data || []).filter(
      (row) => !query || normalizeSearch(row.requestedByName).includes(query),
    )
  }, [requests.data, search])

  const refresh = () => {
    requests.refetch()
    items.refetch()
  }

  const doReject = async () => {
    try {
      await reject(rejecting.id, reason.trim())
      toast.success('الطلب اترفض')
      setRejecting(null)
      setReason('')
      refresh()
    } catch (err) {
      toast.error(err)
    }
  }

  const doClose = async () => {
    try {
      await close(closing.id)
      toast.success('الطلب اتقفل')
      setClosing(null)
      refresh()
    } catch (err) {
      toast.error(err)
    }
  }

  const needsDelivery = (row) =>
    row.status === 'approved' &&
    row.lines.some((line) => (line.qtyApproved ?? 0) - line.qtyIssued > 0)

  return (
    <div className="inv-stack">
      <Toolbar>
        <Tabs
          value={status}
          onChange={setStatus}
          options={[
            { value: 'pending', label: 'في الانتظار' },
            { value: 'approved', label: 'مقبولة وتسليم' },
            { value: 'all', label: 'الكل' },
          ]}
        />
        <Input
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          aria-label="فلتر تاريخ الاحتياج"
          title="فلتر بتاريخ الاحتياج (محتاجه امتي) مش تاريخ الطلب"
          className="inv-filter"
        />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="ابحث باسم الطالب..."
          aria-label="بحث بالاسم"
          className="inv-filter"
        />
        {date && (
          <Button variant="secondary" size="sm" onClick={() => setDate('')}>
            مسح التاريخ
          </Button>
        )}
      </Toolbar>

      {requests.loading && !requests.data ? (
        <SkeletonRows rows={4} cols={3} />
      ) : requests.error ? (
        <ErrorState error={requests.error} onRetry={requests.refetch} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon="inbox"
          title="مفيش طلبات"
          message="مفيش طلبات في الحالة دي. جرّب تبويب تاني."
          inline
        />
      ) : (
        <div className="inv-cards inv-cards--grid">
          {rows.map((row) => {
            const chip = STATUS[row.status] || STATUS.pending
            return (
              <article className="inv-card" key={row.id}>
                <div className="inv-card__head">
                  <div>
                    <div className="inv-card__title">
                      {row.requestedByName || 'بدون اسم'}
                      {row.className && <span className="muted small"> · {row.className}</span>}
                    </div>
                    <div className="inv-card__sub">
                      طلب #{row.id} · {formatDateTime(row.requestedAt)}
                    </div>
                  </div>
                  <Badge kind={chip.kind}>{chip.label}</Badge>
                </div>

                {row.neededDate && (
                  <div className="inv-card__meta">
                    <span>محتاجه: {formatDate(row.neededDate, { withDay: false })}</span>
                  </div>
                )}
                {row.purpose && <div className="inv-note-line">الغرض: {row.purpose}</div>}

                <ul className="inv-lines">
                  {row.lines.map((line) => {
                    const item = itemById.get(line.itemId)
                    return (
                      <li key={line.lineId}>
                        <span>{line.itemName}</span>
                        {line.isNewItem && (
                          <Badge kind="gold" title="هيتضاف للأصناف لما تقبله">
                            مش في المخزن
                          </Badge>
                        )}
                        <span dir="ltr" className="inv-lines__qty">
                          {qtyWithUnit(line.qtyRequested, line.unit)}
                        </span>
                        {line.qtyApproved != null && (
                          <span className="inv-lines__note">
                            مقبول {qtyWithUnit(line.qtyApproved, line.unit)}
                          </span>
                        )}
                        <span className="muted small">
                          {line.isNewItem ? (
                            <>
                              صنف جديد · {line.requestedCategoryName || 'بدون تصنيف'} —
                              هيتضاف للمخزن بالكمية المقبولة
                            </>
                          ) : (
                            <>
                              المتاح دلوقتي:{' '}
                              <span dir="ltr">
                                {item ? qtyWithUnit(item.available, item.unit) : '—'}
                              </span>
                            </>
                          )}
                        </span>
                      </li>
                    )
                  })}
                </ul>

                {row.status === 'rejected' && row.rejectReason && (
                  <div className="inv-note-line">سبب الرفض: {row.rejectReason}</div>
                )}

                <div className="inv-card__actions">
                  {row.status === 'pending' && (
                    <>
                      <IconButton
                        icon={<Icon name="check" size={17} />}
                        label="قبول الطلب"
                        onClick={() => setApproving(row)}
                      />
                      <IconButton
                        icon={<Icon name="close" size={17} />}
                        label="رفض الطلب"
                        danger
                        onClick={() => {
                          setRejecting(row)
                          setReason('')
                        }}
                      />
                    </>
                  )}

                  {row.status === 'approved' && (
                    <>
                      {needsDelivery(row) && (
                        <Button variant="primary" size="sm" onClick={() => onIssue?.(row)}>
                          سلّم
                        </Button>
                      )}
                      <Button variant="secondary" size="sm" onClick={() => setClosing(row)}>
                        إغلاق الطلب
                      </Button>
                    </>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}

      {approving && (
        <ApproveDialog
          request={approving}
          items={itemById}
          pending={pending === 'approve'}
          onClose={() => setApproving(null)}
          onSave={async (lines) => {
            try {
              await approve(approving.id, lines)
              toast.success('الطلب اتقبل')
              setApproving(null)
              refresh()
            } catch (err) {
              // A 409 names the items whose stock ran out.
              toast.error(err)
            }
          }}
        />
      )}

      {rejecting && (
        <Modal
          size="sm"
          title="رفض الطلب"
          sub={rejecting.requestedByName}
          onClose={() => setRejecting(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setRejecting(null)}>
                رجوع
              </Button>
              <Button variant="solid-danger" loading={pending === 'reject'} onClick={doReject}>
                رفض
              </Button>
            </>
          }
        >
          <Field label="سبب الرفض" hint="اختياري — بيظهر لصاحب الطلب">
            <Textarea rows={3} value={reason} onChange={(event) => setReason(event.target.value)} />
          </Field>
        </Modal>
      )}

      {closing && (
        <Modal
          size="sm"
          title="إغلاق الطلب"
          onClose={() => setClosing(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setClosing(null)}>
                رجوع
              </Button>
              <Button variant="primary" loading={pending === 'close'} onClick={doClose}>
                إغلاق
              </Button>
            </>
          }
        >
          <p className="muted">
            هيتقفل طلب {closing.requestedByName}. الكميات اللي اتسلّمت بتفضل في العهدة.
          </p>
        </Modal>
      )}
    </div>
  )
}

/** Per-line approval: default = requested, max = available now, 0 rejects the line. */
function ApproveDialog({ request, items, pending, onClose, onSave }) {
  const maxOf = (line) => {
    const item = items.get(line.itemId)
    return Math.min(line.qtyRequested, item ? item.available : line.qtyRequested)
  }

  const [qtys, setQtys] = useState(() =>
    Object.fromEntries(request.lines.map((line) => [line.lineId, line.qtyRequested])),
  )

  const valueOf = (line) => Math.min(qtys[line.lineId] ?? line.qtyRequested, maxOf(line))

  const setQty = (line, value) => {
    const next = Math.max(0, Math.min(maxOf(line), Number(value) || 0))
    setQtys((current) => ({ ...current, [line.lineId]: next }))
  }

  const total = request.lines.reduce((sum, line) => sum + valueOf(line), 0)

  return (
    <Modal
      title="قبول الطلب"
      sub={request.requestedByName}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button
            variant="primary"
            loading={pending}
            disabled={total === 0}
            onClick={() =>
              onSave(
                request.lines.map((line) => ({
                  lineId: line.lineId,
                  qtyApproved: valueOf(line),
                })),
              )
            }
          >
            قبول
          </Button>
        </>
      }
    >
      <div className="inv-form">
        {request.lines.map((line) => {
          const item = items.get(line.itemId)
          const max = maxOf(line)
          return (
            <div className="inv-approve-line" key={line.lineId}>
              <div>
                <div className="inv-approve-line__name">{line.itemName}</div>
                <div className="muted small">
                  مطلوب <span dir="ltr">{line.qtyRequested}</span> · متاح{' '}
                  <span dir="ltr">{item ? item.available : '—'}</span>
                </div>
              </div>
              <Input
                type="number"
                min={0}
                max={max}
                value={valueOf(line)}
                onChange={(event) => setQty(line, event.target.value)}
                aria-label={`كمية ${line.itemName}`}
                style={{ maxWidth: 110 }}
              />
            </div>
          )
        })}
        <div className="muted small">
          الحد الأقصى لكل سطر هو المطلوب أو المتاح (الأقل). صفر = رفض السطر.
        </div>
      </div>
    </Modal>
  )
}
