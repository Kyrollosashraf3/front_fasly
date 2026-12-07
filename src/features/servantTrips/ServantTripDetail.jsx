import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Field, Input, Select, Textarea } from '../../components/ui/Field'
import { Icon } from '../../components/ui/Icon'
import { Modal } from '../../components/ui/Modal'
import { EmptyState, ErrorState, Loading } from '../../components/ui/States'
import { useAuth } from '../../context/AuthContext'
import { useModal } from '../../context/ModalContext'
import { usePageTitle } from '../../context/TitleContext'
import { useToast } from '../../context/ToastContext'
import { ServantTripAPI, ServantTripSubscriptionAPI } from '../../lib/endpoints'
import { num, todayISO } from '../../lib/format'
import {
  ServantAccount,
  ServantAccountStatement,
  ServantTripAnalysis,
  ServantTripStatus,
} from './ServantTripReports'
import { ServantTripDialog } from './ServantTripDialog'
import '../myTrip/myTrip.css'
import './servantTrips.css'

const ACTIONS = [
  { key: 'register', label: 'تسجيل اشتراك', hint: 'أضف دفعة لخادم', icon: 'plus' },
  { key: 'analysis', label: 'اشتراكات', hint: 'من دفع وكم بقي عليه', icon: 'list' },
  { key: 'status', label: 'حالة الرحلة', hint: 'المتوقع مقابل المحصّل', icon: 'chart' },
  { key: 'account', label: 'حساب خادم', hint: 'دفعات خادم واحد وتاريخها', icon: 'servant' },
  { key: 'statement', label: 'كشف حساب', hint: 'مجموع ما استلمه كل خادم', icon: 'servant' },
]

/**
 * ServantTripDetail — one church-wide servant trip and its money actions.
 *
 * It lives on the same `/myTrip/:tripId` route as a boy trip; the trips page
 * decides which body to open from the `kind=servants` search param.
 */
export default function ServantTripDetail() {
  const { tripId } = useParams()
  const navigate = useNavigate()
  const { can, user } = useAuth()
  const modal = useModal()
  const toast = useToast()

  const [trip, setTrip] = useState(null)
  const [summary, setSummary] = useState([])
  const [payments, setPayments] = useState([])
  const [dialog, setDialog] = useState(null)
  const [view, setView] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const manager = can.manageServantTrips(user)
  usePageTitle(trip?.name || 'رحلات الخدام')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [item, rows, ledger] = await Promise.all([
        ServantTripAPI.get(tripId),
        ServantTripSubscriptionAPI.summary(tripId),
        ServantTripSubscriptionAPI.getForTrip(tripId),
      ])
      setTrip(item)
      setSummary(Array.isArray(rows) ? rows : [])
      setPayments(Array.isArray(ledger) ? ledger : [])
      setError(null)
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }, [tripId])
  useEffect(() => {
    load()
  }, [load])

  const removeTrip = async (item) => {
    if (
      !(await modal.confirm({
        title: `حذف رحلة "${item.name}"؟`,
        message: 'لا يمكن حذف رحلة عليها اشتراكات.',
        confirmLabel: 'حذف الرحلة',
      }))
    )
      return
    try {
      await ServantTripAPI.remove(item.id)
      toast.success('تم حذف الرحلة.')
      setDialog(null)
      navigate('/myTrip?kind=servants', { replace: true })
    } catch (err) {
      toast.error(err)
    }
  }
  const savePayment = async (data, payment) => {
    try {
      if (payment)
        await ServantTripSubscriptionAPI.update(payment.id, {
          type: data.type,
          value: data.value,
          date: data.date,
          note: data.note,
        })
      else await ServantTripSubscriptionAPI.create({ ...data, trip_id: trip.id })
      toast.success(payment ? 'تم تعديل الحركة.' : 'تم تسجيل الاشتراك.')
      setDialog(null)
      await load()
    } catch (err) {
      toast.error(err)
    }
  }
  const removePayment = useCallback(
    async (payment) => {
      if (
        !(await modal.confirm({
          title: 'حذف حركة الاشتراك؟',
          message: `${payment.teacherName || payment.boyName || ''} — ${num(payment.value)} جنيه`,
        }))
      )
        return
      try {
        await ServantTripSubscriptionAPI.remove(payment.id)
        toast.success('تم حذف الحركة.')
        await load()
      } catch (err) {
        toast.error(err)
      }
    },
    [load, modal, toast],
  )

  if (loading) return <Loading label="جارٍ تحميل بيانات الرحلة..." />
  if (error) return <ErrorState error={error} onRetry={load} />
  if (!trip) return <EmptyState icon="calendar" title="الرحلة غير موجودة" />

  const action = ACTIONS.find((item) => item.key === view)

  return (
    <>
      <div className="page-head servant-trips__head">
        <div>
          <Button variant="ghost" onClick={() => navigate('/myTrip?kind=servants')}>
            <Icon name="chevronStart" size={15} /> رحلات الخدام
          </Button>
        </div>
        {manager && (
          <Button
            variant="secondary"
            icon={<Icon name="edit" size={15} />}
            onClick={() => setDialog({ trip })}
          >
            تعديل الرحلة
          </Button>
        )}
      </div>
      <div className="mytrip__detail">
        <div className="mytrip__detail-cost">
          <span>قيمة اشتراك الرحلة</span>
          <strong>{num(trip.cost)} جنيه</strong>
        </div>
        <div className="mytrip__actions mytrip__actions--page">
          {ACTIONS.map((item) => (
            <button
              key={item.key}
              type="button"
              className="mytrip__action"
              onClick={() =>
                item.key === 'register' ? setDialog({ payment: null }) : setView(item.key)
              }
            >
              <span className="mytrip__action-icon">
                <Icon name={item.icon} size={20} />
              </span>
              <span className="mytrip__action-text">
                <strong>{item.label}</strong>
                <span>{item.hint}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
      {action && (
        <Modal
          open
          title={action.label}
          sub={trip.name}
          size="lg"
          onClose={() => setView(null)}
          footer={
            <Button variant="secondary" onClick={() => setView(null)}>
              إغلاق
            </Button>
          }
        >
          {action.key === 'analysis' && <ServantTripAnalysis rows={summary} />}
          {action.key === 'status' && (
            <ServantTripStatus rows={summary} tripCost={trip.cost} />
          )}
          {action.key === 'account' && (
            <ServantAccount rows={summary} payments={payments} tripCost={trip.cost} />
          )}
          {action.key === 'statement' && (
            <ServantAccountStatement
              payments={payments}
              onEdit={(payment) => setDialog({ payment })}
              onRemove={removePayment}
            />
          )}
        </Modal>
      )}
      {dialog?.trip && (
        <ServantTripDialog
          trip={dialog.trip}
          onClose={() => setDialog(null)}
          onSaved={load}
          onDelete={removeTrip}
        />
      )}
      {dialog && Object.hasOwn(dialog, 'payment') && (
        <PaymentForm
          trip={trip}
          summary={summary}
          payment={dialog.payment}
          onClose={() => setDialog(null)}
          onSave={savePayment}
        />
      )}
    </>
  )
}

function PaymentForm({ trip, summary, payment, onClose, onSave }) {
  const [teacherId, setTeacherId] = useState(String(payment?.teacherAssignmentId || ''))
  const [type, setType] = useState(payment?.type || 'charge')
  const [value, setValue] = useState(payment ? String(payment.value) : '')
  const [date, setDate] = useState(payment?.date || payment?.created_at?.slice(0, 10) || todayISO())
  const [note, setNote] = useState(payment?.note || '')
  const [busy, setBusy] = useState(false)
  const row = summary.find((item) => String(item.teacher_id) === teacherId)
  const sameTeacher = payment && teacherId === String(payment.teacherAssignmentId)
  const oldDelta = sameTeacher
    ? payment.type === 'recover'
      ? -Number(payment.value)
      : Number(payment.value)
    : 0
  const balance = (row?.remaining ?? trip.cost) + oldDelta
  const charged =
    (row?.total_charged ?? 0) -
    (sameTeacher && payment.type === 'charge' ? Number(payment.value) : 0)
  const amount = Number(value)
  const invalid =
    value === '' || !Number.isFinite(amount) || amount < 0 || (type === 'recover' && amount <= 0)
  const excess = type === 'charge' ? amount > balance : amount > charged
  const submit = async (event) => {
    event.preventDefault()
    if (!teacherId || invalid || excess) return
    setBusy(true)
    await onSave(
      { teacher_id: Number(teacherId), type, value: amount, date, note: note.trim() || null },
      payment,
    )
    setBusy(false)
  }
  return (
    <Modal
      title={payment ? 'تعديل حركة الاشتراك' : 'تسجيل اشتراك خادم'}
      sub={trip.name}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button variant="primary" loading={busy} onClick={submit}>
            {payment ? 'حفظ' : 'تسجيل'}
          </Button>
        </>
      }
    >
      <form className="stack" onSubmit={submit}>
        <Field label="الخادم" required htmlFor="servant-trip-teacher">
          <Select
            id="servant-trip-teacher"
            value={teacherId}
            onChange={(e) => setTeacherId(e.target.value)}
            searchable
            searchPlaceholder="ابحث باسم الخادم..."
            disabled={Boolean(payment)}
          >
            <option value="">— اختر الخادم —</option>
            {summary.map((item) => (
              <option key={item.teacher_id} value={item.teacher_id}>
                {item.teacher_name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="نوع الحركة" htmlFor="servant-trip-type">
          <Select id="servant-trip-type" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="charge">دفع</option>
            <option value="recover">استرداد</option>
          </Select>
        </Field>
        <Field
          label="المبلغ (جنيه)"
          required
          htmlFor="servant-trip-value"
          hint={
            row
              ? `المدفوع ${num(row.total_paid)} — الباقي ${num(Math.max(0, balance))}`
              : undefined
          }
        >
          <Input
            id="servant-trip-value"
            type="number"
            min="0"
            step="1"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </Field>
        <Field label="التاريخ" htmlFor="servant-trip-payment-date">
          <Input
            id="servant-trip-payment-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </Field>
        <Field label="ملاحظة" htmlFor="servant-trip-note">
          <Textarea
            id="servant-trip-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
          />
        </Field>
        {excess && <p className="servant-trips__error">المبلغ أكبر من الرصيد المتاح.</p>}
      </form>
    </Modal>
  )
}
