import { useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Field, Input, Select, Textarea } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { SearchSelect } from '../../components/ui/SearchSelect'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { Tabs, Toolbar } from '../../components/ui/Toolbar'
import { formatDate, formatTime, formatTimeEnd, todayISO } from '../../lib/format'
import RecordVisitDialog from './RecordVisitDialog'
import SlotTimePicker from './SlotTimePicker'
import {
  useAvailableSlots,
  useVisitActions,
  useVisitFathers,
  useVisitRequests,
} from './useVisits'

const STATUS = {
  pending: { kind: 'gold', label: 'في الانتظار' },
  approved: { kind: 'green', label: 'اتقبل' },
  rejected: { kind: 'neutral', label: 'اترفض' },
  cancelled: { kind: 'neutral', label: 'اتلغى' },
}

const DURATIONS = [10, 15, 20, 25, 30]

/** «الطلبات» — what the father / secretary sees and answers. */
export default function VisitRequests() {
  const toast = useToast()
  const { can, currentRole } = useAuth()
  const fathers = useVisitFathers()
  const { pending, approve, reject, cancel } = useVisitActions()

  const [status, setStatus] = useState('pending')
  const [fatherId, setFatherId] = useState('')
  const [date, setDate] = useState('')
  const [rejecting, setRejecting] = useState(null)
  const [reason, setReason] = useState('')
  const [rescheduling, setRescheduling] = useState(null)
  const [recording, setRecording] = useState(null)

  const requests = useVisitRequests({
    status: status === 'all' ? '' : status,
    fatherId,
    dateFrom: date,
    dateTo: date,
  })

  const rows = requests.data || []
  const fatherOptions = (fathers.data || []).map((row) => ({
    value: String(row.fatherAssignmentId),
    label: row.fatherName,
  }))
  // The father's own requests already come narrowed from the API; only the
  // secretary / owner need to pick whose requests to see.
  const showFatherFilter = currentRole !== 'abona' && fatherOptions.length > 1
  const canRecord = can.recordVisits()

  const refresh = () => {
    requests.refetch()
  }

  const doApprove = async (row, changes = {}) => {
    try {
      await approve(row.id, changes)
      toast.success(changes.visitTime ? 'الطلب اتقبل بالميعاد الجديد' : 'الطلب اتقبل')
      setRescheduling(null)
      refresh()
    } catch (err) {
      if (err?.status === 409) toast.error('الميعاد ده بيتعارض مع طلب تاني')
      else toast.error(err)
    }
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

  const doCancel = async (row) => {
    try {
      await cancel(row.id)
      toast.success('الطلب اتلغى')
      refresh()
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <div className="visit-stack">
      <Toolbar>
        <Tabs
          value={status}
          onChange={setStatus}
          options={[
            { value: 'pending', label: 'في الانتظار' },
            { value: 'approved', label: 'مقبولة' },
            { value: 'all', label: 'الكل' },
          ]}
        />
        {showFatherFilter && (
          <SearchSelect
            value={fatherId}
            onChange={setFatherId}
            options={fatherOptions}
            placeholder="كل الأباء"
            clearable
            className="visit-filter"
          />
        )}
        <Input
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          aria-label="فلتر التاريخ"
          className="visit-filter"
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
          message="مفيش طلبات في الحالة دي. جرّب تبويب تاني أو امسح الفلاتر."
          inline
        />
      ) : (
        <div className="visit-cards">
          {rows.map((row) => {
            const chip = STATUS[row.status] || STATUS.pending
            return (
              <article className="visit-card" key={row.id}>
                <div className="visit-card__head">
                  <div>
                    <div className="visit-card__title">{row.personName}</div>
                    <div className="visit-card__sub">
                      طلب من {row.requestedByName || '—'} · عند {row.fatherName}
                    </div>
                  </div>
                  <Badge kind={chip.kind}>{chip.label}</Badge>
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

                <div className="visit-card__actions">
                  {row.status === 'pending' && (
                    <>
                      <Button
                        variant="primary"
                        size="sm"
                        loading={pending === 'approve'}
                        onClick={() => doApprove(row)}
                      >
                        قبول
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setRescheduling(row)}
                      >
                        تعديل وقبول
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setRejecting(row)
                          setReason('')
                        }}
                      >
                        رفض
                      </Button>
                    </>
                  )}

                  {row.status === 'approved' && (
                    <>
                      {canRecord && (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() =>
                            setRecording({
                              personId: row.personId,
                              personName: row.personName,
                              requestId: row.id,
                              visitDate: row.visitDate,
                            })
                          }
                        >
                          سجّل الاعتراف
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={pending === 'cancel'}
                        onClick={() => doCancel(row)}
                      >
                        إلغاء
                      </Button>
                    </>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}

      {rejecting && (
        <Modal
          size="sm"
          title="رفض الطلب"
          sub={`${rejecting.personName} — ${formatDate(rejecting.visitDate)}`}
          onClose={() => setRejecting(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setRejecting(null)}>
                رجوع
              </Button>
              <Button variant="solid-danger" loading={pending === 'reject'} onClick={doReject}>
                رفض الطلب
              </Button>
            </>
          }
        >
          <Field label="سبب الرفض" hint="اختياري — بيظهر لصاحب الطلب">
            <Textarea
              rows={3}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="مثال: الأب مش متاح في اليوم ده"
            />
          </Field>
        </Modal>
      )}

      {rescheduling && (
        <RescheduleDialog
          request={rescheduling}
          pending={pending === 'approve'}
          onClose={() => setRescheduling(null)}
          onSave={(changes) => doApprove(rescheduling, changes)}
        />
      )}

      {recording && (
        <RecordVisitDialog
          preset={recording}
          onClose={() => setRecording(null)}
          onSaved={refresh}
        />
      )}
    </div>
  )
}

/** «تعديل وقبول»: date + the same fitting-time picker used on the booking tab. */
function RescheduleDialog({ request, pending, onClose, onSave }) {
  const [date, setDate] = useState(request.visitDate)
  const [minutes, setMinutes] = useState(request.minutes || 20)
  const [time, setTime] = useState(String(request.visitTime || '').slice(0, 5))
  const available = useAvailableSlots(request.fatherAssignmentId, date)
  const windows = available.data || []

  const changeDate = (next) => {
    setDate(next)
    setTime('')
  }

  return (
    <Modal
      title="تعديل وقبول"
      sub={`${request.personName} — عند ${request.fatherName}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button
            variant="primary"
            loading={pending}
            disabled={!time}
            onClick={() => onSave({ visitDate: date, visitTime: time, minutes })}
          >
            قبول بالميعاد الجديد
          </Button>
        </>
      }
    >
      <div className="visit-form">
        <div className="visit-form__row">
          <Field label="التاريخ" required>
            <Input type="date" value={date} min={todayISO()} onChange={(e) => changeDate(e.target.value)} />
          </Field>
          <Field label="المدة" required>
            <Select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
              {DURATIONS.map((value) => (
                <option key={value} value={value}>
                  {value} دقيقة
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field label="وقت البداية" required>
          {available.loading && !available.data ? (
            <div className="muted small">جارٍ تحميل المواعيد...</div>
          ) : available.error ? (
            <ErrorState error={available.error} onRetry={available.refetch} />
          ) : windows.length === 0 ? (
            <div className="visit-empty">مفيش مواعيد متاحة في اليوم ده.</div>
          ) : (
            <SlotTimePicker
              windows={windows}
              minutes={minutes}
              value={time}
              onChange={setTime}
              // The request's own appointment is still "busy" on the server,
              // but only on its original day.
              includeTime={date === request.visitDate ? request.visitTime : undefined}
            />
          )}
        </Field>
      </div>
    </Modal>
  )
}
