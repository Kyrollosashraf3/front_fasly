import { useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { Badge } from '../../components/ui/Badge'
import { Button, IconButton } from '../../components/ui/Button'
import { ContactActions } from '../../components/ui/ContactActions'
import { Field, Input, Select, Textarea } from '../../components/ui/Field'
import { Icon } from '../../components/ui/Icon'
import { Modal } from '../../components/ui/Modal'
import { SearchSelect } from '../../components/ui/SearchSelect'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { Table } from '../../components/ui/Table'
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
        <Table
          stackOnMobile
          rows={rows}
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
                  <span className="xsmall muted">
                    طلب من {row.requestedByName || '—'}
                  </span>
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
                const chip = STATUS[row.status] || STATUS.pending
                return (
                  <span className="visit-who">
                    <Badge kind={chip.kind}>{chip.label}</Badge>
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
              render: (row) => (
                <div className="visit-actions">
                  {row.status === 'pending' && (
                    <>
                      <IconButton
                        icon={<Icon name="check" size={16} />}
                        label="قبول"
                        onClick={() => doApprove(row)}
                      />
                      <IconButton
                        icon={<Icon name="calendar" size={16} />}
                        label="تعديل وقبول"
                        onClick={() => setRescheduling(row)}
                      />
                      <IconButton
                        icon={<Icon name="close" size={16} />}
                        label="رفض"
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
                      {canRecord && (
                        <IconButton
                          icon={<Icon name="clipboard" size={16} />}
                          label="سجّل الاعتراف"
                          onClick={() =>
                            setRecording({
                              personId: row.personId,
                              personName: row.personName,
                              requestId: row.id,
                              visitDate: row.visitDate,
                            })
                          }
                        />
                      )}
                      <IconButton
                        icon={<Icon name="trash" size={16} />}
                        label="إلغاء الطلب"
                        danger
                        onClick={() => doCancel(row)}
                      />
                    </>
                  )}
                </div>
              ),
            },
          ]}
        />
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
