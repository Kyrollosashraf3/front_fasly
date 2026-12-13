import { useMemo, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { Badge } from '../../components/ui/Badge'
import { Button, IconButton } from '../../components/ui/Button'
import { Input } from '../../components/ui/Field'
import { ContactActions } from '../../components/ui/ContactActions'
import { Icon } from '../../components/ui/Icon'
import { Modal } from '../../components/ui/Modal'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { Table } from '../../components/ui/Table'
import { formatDate, formatTime, formatTimeEnd, todayISO } from '../../lib/format'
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
  // يوم افتراضي = النهاردة، وبحث بالاسم بيتجاهل التاريخ ويجيب الطلب من أي يوم.
  const [day, setDay] = useState(todayISO())
  const [search, setSearch] = useState('')

  const term = search.trim()
  const shown = useMemo(() => {
    const all = requests.data || []
    if (term) return all.filter((row) => (row.personName || '').includes(term))
    return day ? all.filter((row) => row.visitDate === day) : all
  }, [requests.data, term, day])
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
      <div className="visit-filters">
        <label className="visit-filter">
          <span className="visit-filter__label">التاريخ</span>
          <Input
            type="date"
            value={day}
            onChange={(event) => setDay(event.target.value)}
            aria-label="فلتر تاريخ الحجز"
          />
        </label>
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="ابحث بالاسم — بيجيب الطلب في أي تاريخ"
          aria-label="بحث باسم الشخص"
          className="visit-filter"
        />
        {(term || day !== todayISO()) && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setSearch('')
              setDay(todayISO())
            }}
          >
            رجوع للنهاردة
          </Button>
        )}
      </div>

      {requests.loading && !requests.data ? (
        <SkeletonRows rows={3} cols={3} />
      ) : requests.error ? (
        <ErrorState error={requests.error} onRetry={requests.refetch} />
      ) : shown.length === 0 ? (
        <EmptyState
          icon="calendar"
          title={term ? 'مفيش حجز بالاسم ده' : 'مفيش حجوزات في اليوم ده'}
          message={
            term
              ? 'جرّب جزء من الاسم، أو امسح البحث عشان تشوف حجوزات اليوم.'
              : 'غيّر التاريخ، أو احجز اعتراف جديد من تبويب «احجز اعتراف».'
          }
          action={<Button variant="primary" onClick={onBook}>احجز اعتراف</Button>}
          inline
        />
      ) : (
        <Table
          stackOnMobile
          rows={shown}
          rowKey={(row) => row.id}
          columns={[
            {
              key: 'personName',
              label: 'الشخص',
              mobile: 'الشخص',
              render: (row) => (
                <span className="visit-who">
                  <span>{row.personName}</span>
                  <ContactActions phone={row.personPhone} phone2={row.personPhone2} />
                </span>
              ),
            },
            {
              key: 'fatherName',
              label: 'عند',
              mobile: 'عند',
              render: (row) => row.fatherName || '—',
            },
            {
              key: 'visitDate',
              label: 'اليوم',
              mobile: 'اليوم',
              render: (row) => formatDate(row.visitDate),
            },
            {
              key: 'visitTime',
              label: 'الميعاد',
              mobile: 'الميعاد',
              align: 'center',
              render: (row) => (
                <span dir="ltr" className="visit-clock">
                  {formatTime(row.visitTime)} — {formatTimeEnd(row.visitTime, row.minutes)}
                </span>
              ),
            },
            {
              key: 'status',
              label: 'الحالة',
              mobile: 'الحالة',
              sortable: false,
              render: (row) => {
                const status = STATUS[row.status] || STATUS.pending
                return (
                  <span className="visit-who">
                    <Badge kind={status.kind}>{status.label}</Badge>
                    {row.origVisitDate && (
                      <span className="xsmall muted">
                        اتغير من {formatDate(row.origVisitDate, { withDay: false })}{' '}
                        {formatTime(row.origVisitTime)}
                      </span>
                    )}
                    {row.status === 'rejected' && row.rejectReason && (
                      <span className="xsmall muted">سبب الرفض: {row.rejectReason}</span>
                    )}
                  </span>
                )
              },
            },
            {
              key: 'actions',
              label: '',
              sortable: false,
              render: (row) => {
                const active = row.status === 'pending' || row.status === 'approved'
                if (!active) return null
                return (
                  <IconButton
                    icon={<Icon name="trash" size={16} />}
                    label="إلغاء الحجز"
                    danger
                    disabled={pending === 'cancel'}
                    onClick={() => setCancelId(row.id)}
                  />
                )
              },
            },
          ]}
        />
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
