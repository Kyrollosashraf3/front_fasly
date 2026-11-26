import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Button, IconButton } from '../../../../../copilot-worktrees/front_fasly/kyrollosashraf3-miniature-succotash/src/components/ui/Button'
import { Field, Input, Select, Textarea } from '../../../../../copilot-worktrees/front_fasly/kyrollosashraf3-miniature-succotash/src/components/ui/Field'
import { Icon } from '../../../../../copilot-worktrees/front_fasly/kyrollosashraf3-miniature-succotash/src/components/ui/Icon'
import { Modal } from '../../../../../copilot-worktrees/front_fasly/kyrollosashraf3-miniature-succotash/src/components/ui/Modal'
import { EmptyState, ErrorState, Loading } from '../../../../../copilot-worktrees/front_fasly/kyrollosashraf3-miniature-succotash/src/components/ui/States'
import { useAuth } from '../../../../../copilot-worktrees/front_fasly/kyrollosashraf3-miniature-succotash/src/context/AuthContext'
import { useModal } from '../../../../../copilot-worktrees/front_fasly/kyrollosashraf3-miniature-succotash/src/context/ModalContext'
import { usePageTitle } from '../../../../../copilot-worktrees/front_fasly/kyrollosashraf3-miniature-succotash/src/context/TitleContext'
import { useToast } from '../../../../../copilot-worktrees/front_fasly/kyrollosashraf3-miniature-succotash/src/context/ToastContext'
import { ServantTripAPI, ServantTripSubscriptionAPI } from '../../../../../copilot-worktrees/front_fasly/kyrollosashraf3-miniature-succotash/src/lib/endpoints'
import { formatDate, num, todayISO } from '../../../../../copilot-worktrees/front_fasly/kyrollosashraf3-miniature-succotash/src/lib/format'
import {
  ServantAccount,
  ServantAccountStatement,
  ServantTripAnalysis,
  ServantTripStatus,
} from './ServantTripReports'
import '../myTrip/myTrip.css'
import './servantTrips.css'

const ACTIONS = [
  { key: 'register', label: 'تسجيل اشتراك', hint: 'أضف دفعة لخادم', icon: 'plus' },
  { key: 'analysis', label: 'اشتراكات', hint: 'من دفع وكم بقي عليه', icon: 'list' },
  { key: 'status', label: 'حالة الرحلة', hint: 'المتوقع مقابل المحصّل', icon: 'chart' },
  { key: 'account', label: 'حساب خادم', hint: 'دفعات خادم واحد وتاريخها', icon: 'servant' },
  { key: 'statement', label: 'كشف حساب', hint: 'مجموع ما استلمه كل خادم', icon: 'servant' },
]

export default function ServantTripsPage() {
  const { tripId } = useParams()
  const navigate = useNavigate()
  const { can, user } = useAuth()
  const modal = useModal()
  const toast = useToast()
  const [status, setStatus] = useState('active')
  const [trips, setTrips] = useState([])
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
      if (tripId) {
        const [item, rows, ledger] = await Promise.all([
          ServantTripAPI.get(tripId),
          ServantTripSubscriptionAPI.summary(tripId),
          ServantTripSubscriptionAPI.getForTrip(tripId),
        ])
        setTrip(item)
        setSummary(Array.isArray(rows) ? rows : [])
        setPayments(Array.isArray(ledger) ? ledger : [])
      } else {
        const rows = await ServantTripAPI.list({ status })
        setTrips(Array.isArray(rows) ? rows : [])
        setTrip(null)
      }
      setError(null)
    } catch (err) { setError(err) }
    finally { setLoading(false) }
  }, [tripId, status])
  useEffect(() => { load() }, [load])

  const saveTrip = async (data, original) => {
    try {
      if (original) await ServantTripAPI.update(original.id, data)
      else await ServantTripAPI.create(data)
      toast.success(original ? 'تم تعديل الرحلة.' : 'تمت إضافة الرحلة.')
      setDialog(null)
      await load()
    } catch (err) { toast.error(err) }
  }
  const removeTrip = async (item) => {
    if (!await modal.confirm({ title: `حذف رحلة "${item.name}"؟`, message: 'لا يمكن حذف رحلة عليها اشتراكات.', confirmLabel: 'حذف الرحلة' })) return
    try {
      await ServantTripAPI.remove(item.id)
      toast.success('تم حذف الرحلة.')
      setDialog(null)
      if (tripId) navigate('/servant-trips', { replace: true })
      else await load()
    } catch (err) { toast.error(err) }
  }
  const savePayment = async (data, payment) => {
    try {
      if (payment) await ServantTripSubscriptionAPI.update(payment.id, { type: data.type, value: data.value, date: data.date, note: data.note })
      else await ServantTripSubscriptionAPI.create({ ...data, trip_id: trip.id })
      toast.success(payment ? 'تم تعديل الحركة.' : 'تم تسجيل الاشتراك.')
      setDialog(null)
      await load()
    } catch (err) { toast.error(err) }
  }
  const removePayment = useCallback(async (payment) => {
    if (!await modal.confirm({ title: 'حذف حركة الاشتراك؟', message: `${payment.teacher_name} — ${num(payment.value)} جنيه` })) return
    try {
      await ServantTripSubscriptionAPI.remove(payment.id)
      toast.success('تم حذف الحركة.')
      await load()
    } catch (err) { toast.error(err) }
  }, [load, modal, toast])

  if (loading) return <Loading label="جارٍ تحميل رحلات الخدام..." />
  if (error) return <ErrorState error={error} onRetry={load} />
  if (tripId && String(trip?.id) !== tripId) {
    return <Loading label="جارٍ تحميل بيانات الرحلة..." />
  }

  if (!tripId) {
    const inactive = status === 'inactive'
    return <>
      <div className="page-head"><div className="page-head__sub">{trips.length} رحلة {inactive ? 'قديمة' : 'نشطة'} — لكل خدام الكنيسة</div>{manager && <Button variant="primary" icon={<Icon name="plus" size={16} />} onClick={() => setDialog({ trip: null })}>إضافة رحلة للخدام</Button>}</div>
      {trips.length ? <div className="servant-trips__grid">{trips.map((item) => <div className="servant-trips__card" key={item.id}><button className="servant-trips__open" onClick={() => navigate(`/servant-trips/${item.id}`)}><Icon name="servant" size={28} /><strong>{item.name}</strong><span>{num(item.cost)} جنيه لكل خادم</span><small>{formatDate(item.created_at, { withDay: false })}</small></button>{manager && <IconButton className="servant-trips__edit" icon={<Icon name="edit" size={15} />} label="تعديل الرحلة" onClick={() => setDialog({ trip: item })} />}</div>)}</div> : <EmptyState icon="servant" title={inactive ? 'لا توجد رحلات قديمة' : 'لا توجد رحلات نشطة'} message="الرحلة متاحة لخدام كل فصول الكنيسة." action={manager && !inactive ? <Button variant="primary" onClick={() => setDialog({ trip: null })}>أضف أول رحلة</Button> : null} />}
      <div className="servant-trips__footer"><Button variant="ghost" onClick={() => setStatus(inactive ? 'active' : 'inactive')}>{inactive ? 'الرحلات النشطة' : 'الرحلات القديمة'}</Button></div>
      {dialog && <TripForm trip={dialog.trip} onClose={() => setDialog(null)} onSave={saveTrip} onDelete={removeTrip} />}
    </>
  }

  const action = ACTIONS.find((item) => item.key === view)

  return <>
    <div className="page-head servant-trips__head">
      <div>
        <Button variant="ghost" onClick={() => navigate('/servant-trips')}>
          <Icon name="chevronStart" size={15} /> رحلات الخدام
        </Button>
      </div>
      <Button variant="secondary" icon={<Icon name="edit" size={15} />} onClick={() => setDialog({ trip })}>
        تعديل الرحلة
      </Button>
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
            onClick={() => item.key === 'register' ? setDialog({ payment: null }) : setView(item.key)}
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
        footer={<Button variant="secondary" onClick={() => setView(null)}>إغلاق</Button>}
      >
        {action.key === 'analysis' && <ServantTripAnalysis rows={summary} />}
        {action.key === 'status' && <ServantTripStatus rows={summary} tripCost={trip.cost} />}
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
    {dialog?.trip && <TripForm trip={dialog.trip} onClose={() => setDialog(null)} onSave={saveTrip} onDelete={removeTrip} />}
    {dialog && Object.hasOwn(dialog, 'payment') && <PaymentForm trip={trip} summary={summary} payment={dialog.payment} onClose={() => setDialog(null)} onSave={savePayment} />}
  </>
}

function TripForm({ trip, onClose, onSave, onDelete }) {
  const [name, setName] = useState(trip?.name || '')
  const [cost, setCost] = useState(trip ? String(trip.cost) : '')
  const [date, setDate] = useState(trip?.created_at || todayISO())
  const [status, setStatus] = useState(trip?.status || 'active')
  const [busy, setBusy] = useState(false)
  const submit = async (event) => {
    event.preventDefault()
    if (!name.trim() || cost === '' || !Number.isFinite(Number(cost)) || Number(cost) < 0) return
    setBusy(true)
    await onSave({ name: name.trim(), cost: Number(cost), created_at: date || undefined, ...(trip ? { status } : {}) }, trip)
    setBusy(false)
  }
  return <Modal title={trip ? 'تعديل رحلة الخدام' : 'إضافة رحلة للخدام'} sub="لخدام كل فصول الكنيسة" onClose={onClose} footer={<>{trip && <Button variant="danger" onClick={() => onDelete(trip)}>حذف الرحلة</Button>}<Button variant="secondary" onClick={onClose}>إلغاء</Button><Button variant="primary" loading={busy} onClick={submit}>{trip ? 'حفظ' : 'إضافة'}</Button></>}>
    <form className="stack" onSubmit={submit}><Field label="اسم الرحلة" required htmlFor="servant-trip-name"><Input id="servant-trip-name" value={name} onChange={(e) => setName(e.target.value)} /></Field><Field label="قيمة الاشتراك لكل خادم (جنيه)" required htmlFor="servant-trip-cost"><Input id="servant-trip-cost" type="number" min="0" step="1" value={cost} onChange={(e) => setCost(e.target.value)} /></Field><Field label="التاريخ" htmlFor="servant-trip-date"><Input id="servant-trip-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>{trip && <Field label="الحالة" htmlFor="servant-trip-status"><Select id="servant-trip-status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="active">نشطة</option><option value="inactive">قديمة</option></Select></Field>}</form>
  </Modal>
}

function PaymentForm({ trip, summary, payment, onClose, onSave }) {
  const [teacherId, setTeacherId] = useState(String(payment?.teacher_id || ''))
  const [type, setType] = useState(payment?.type || 'charge')
  const [value, setValue] = useState(payment ? String(payment.value) : '')
  const [date, setDate] = useState(payment?.date || payment?.created_at?.slice(0, 10) || todayISO())
  const [note, setNote] = useState(payment?.note || '')
  const [busy, setBusy] = useState(false)
  const row = summary.find((item) => String(item.teacher_id) === teacherId)
  const sameTeacher = payment && teacherId === String(payment.teacher_id)
  const oldDelta = sameTeacher ? (payment.type === 'recover' ? -Number(payment.value) : Number(payment.value)) : 0
  const balance = (row?.remaining ?? trip.cost) + oldDelta
  const charged = (row?.total_charged ?? 0) - (sameTeacher && payment.type === 'charge' ? Number(payment.value) : 0)
  const amount = Number(value)
  const invalid = value === '' || !Number.isFinite(amount) || amount < 0 || (type === 'recover' && amount <= 0)
  const excess = type === 'charge' ? amount > balance : amount > charged
  const submit = async (event) => {
    event.preventDefault()
    if (!teacherId || invalid || excess) return
    setBusy(true)
    await onSave({ teacher_id: Number(teacherId), type, value: amount, date, note: note.trim() || null }, payment)
    setBusy(false)
  }
  return <Modal title={payment ? 'تعديل حركة الاشتراك' : 'تسجيل اشتراك خادم'} sub={trip.name} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>إلغاء</Button><Button variant="primary" loading={busy} onClick={submit}>{payment ? 'حفظ' : 'تسجيل'}</Button></>}>
    <form className="stack" onSubmit={submit}><Field label="الخادم" required htmlFor="servant-trip-teacher"><Select id="servant-trip-teacher" value={teacherId} onChange={(e) => setTeacherId(e.target.value)} searchable searchPlaceholder="ابحث باسم الخادم..." disabled={Boolean(payment)}><option value="">— اختر الخادم —</option>{summary.map((item) => <option key={item.teacher_id} value={item.teacher_id}>{item.teacher_name}</option>)}</Select></Field><Field label="نوع الحركة" htmlFor="servant-trip-type"><Select id="servant-trip-type" value={type} onChange={(e) => setType(e.target.value)}><option value="charge">دفع</option><option value="recover">استرداد</option></Select></Field><Field label="المبلغ (جنيه)" required htmlFor="servant-trip-value" hint={row ? `المدفوع ${num(row.total_paid)} — الباقي ${num(Math.max(0, balance))}` : undefined}><Input id="servant-trip-value" type="number" min="0" step="1" value={value} onChange={(e) => setValue(e.target.value)} /></Field><Field label="التاريخ" htmlFor="servant-trip-payment-date"><Input id="servant-trip-payment-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field><Field label="ملاحظة" htmlFor="servant-trip-note"><Textarea id="servant-trip-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} /></Field>{excess && <p className="servant-trips__error">المبلغ أكبر من الرصيد المتاح.</p>}</form>
  </Modal>
}
