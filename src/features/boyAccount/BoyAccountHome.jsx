import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useToast } from '../../context/ToastContext'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Field, Input, Textarea } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { EmptyState, ErrorState, Loading } from '../../components/ui/States'
import { BoyMeAPI } from '../../lib/endpoints'
import { formatDate, num } from '../../lib/format'
import './boyAccount.css'

const KIND_LABELS = {
  task_reward: 'مكافأة مسابقة',
  send: 'تحويل من الخادم',
  charge: 'شحن',
  deduct: 'خصم',
  trip_payment: 'دفع رحلة',
  refund: 'استرجاع',
}

/**
 * BoyAccountHome — حساب الولد: محفظته، حضوره، رحلاته، ومسابقاته.
 */
export default function BoyAccountHome() {
  const toast = useToast()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [busyTrip, setBusyTrip] = useState(null)
  const [editOpen, setEditOpen] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setData(await BoyMeAPI.overview())
      setError(null)
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const payTrip = async (trip) => {
    setBusyTrip(trip.id)
    try {
      await BoyMeAPI.payTrip(trip.id)
      toast.success(`اتحجزت رحلة ${trip.name} بالطايو.`)
      await load()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusyTrip(null)
    }
  }

  if (loading) return <Loading label="جارٍ تحميل حسابك..." />
  if (error) return <ErrorState error={error} onRetry={load} />
  if (!data) return null

  const wallet = data.wallet || { balance: 0, transactions: [] }
  const attendance = data.attendance || {}
  const trips = data.trips || []
  const tasks = data.pending_tasks || []
  const standings = data.team_standings || []

  return (
    <div className="boy-account">
      {/* المحفظة */}
      <section className="boy-account__wallet">
        <div className="boy-account__wallet-top">
          <span className="boy-account__wallet-label">محفظتي</span>
          <span className="boy-account__wallet-value">
            {num(wallet.balance)} <small>طايو</small>
          </span>
        </div>
        {wallet.transactions.length > 0 && (
          <ul className="boy-account__tx-list">
            {wallet.transactions.slice(0, 8).map((tx) => (
              <li key={tx.id} className="boy-account__tx">
                <span className={`boy-account__tx-amount${tx.amount < 0 ? ' is-out' : ''}`}>
                  {tx.amount > 0 ? '+' : ''}
                  {num(tx.amount)}
                </span>
                <span className="boy-account__tx-kind">
                  {KIND_LABELS[tx.kind] || tx.kind}
                </span>
                {tx.note && <span className="boy-account__tx-note">{tx.note}</span>}
                <span className="boy-account__tx-date">{formatDate(tx.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* الحضور والقداس */}
      <section className="boy-account__stats">
        <div className="boy-account__stat">
          <span>نسبة الحضور</span>
          <strong>{attendance.attendance_percent ?? 0}%</strong>
          <small>
            {attendance.present ?? 0} من {attendance.total_sessions ?? 0} جمعة
          </small>
        </div>
        <div className="boy-account__stat">
          <span>نسبة القداس</span>
          <strong>{attendance.liturgy_percent ?? 0}%</strong>
          <small>
            {attendance.liturgy ?? 0} من {attendance.total_sessions ?? 0} جمعة
          </small>
        </div>
        <div className="boy-account__quick">
          <Link to="/visits" className="btn btn-secondary btn-sm">
            طلب اعتراف
          </Link>
          <Button size="sm" onClick={() => setEditOpen(true)}>
            تعديل بياناتي
          </Button>
          <Link to="/profile" className="btn btn-ghost btn-sm">
            صوري وحسابي
          </Link>
        </div>
      </section>

      {/* الرحلات */}
      <section className="boy-account__section">
        <h3 className="boy-account__title">الرحلات المتاحة</h3>
        {trips.length === 0 ? (
          <EmptyState icon="calendar" title="لا توجد رحلات" message="لسه مفيش رحلات معروضة لفصلك." inline />
        ) : (
          <div className="boy-account__cards">
            {trips.map((trip) => (
              <div key={trip.id} className="boy-account__trip">
                <div className="boy-account__trip-info">
                  <strong>{trip.name}</strong>
                  <span className="small muted">التكلفة: {num(trip.cost)} طايو</span>
                </div>
                {trip.registered ? (
                  <Badge kind="green">محجوز</Badge>
                ) : (
                  <Button
                    size="sm"
                    variant="primary"
                    loading={busyTrip === trip.id}
                    disabled={!trip.can_pay_tokens || Boolean(busyTrip)}
                    onClick={() => payTrip(trip)}
                  >
                    احجز وادفع بالطايو
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* المسابقات اللي لسه ما سمّعهاش */}
      <section className="boy-account__section">
        <h3 className="boy-account__title">مسابقات لسه ما سمّعتهاش</h3>
        {tasks.length === 0 ? (
          <EmptyState icon="trophy" title="خلصت كل المسابقات" message="مفيش مسابقات متبقية." inline />
        ) : (
          <div className="boy-account__cards">
            {tasks.map((task) => (
              <div key={task.id} className="boy-account__trip">
                <div className="boy-account__trip-info">
                  <strong>{task.task_name}</strong>
                  <span className="small muted">المكافأة: {num(task.value)} طايو</span>
                </div>
                <Badge kind="gold">{num(task.value)} طايو</Badge>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* تنافس الفرق */}
      {standings.length > 0 && (
        <section className="boy-account__section">
          <h3 className="boy-account__title">ترتيب الفرق</h3>
          <ol className="boy-account__teams">
            {standings.map((row, index) => (
              <li key={row.teamId} className="boy-account__team">
                <span className="boy-account__team-no">{index + 1}</span>
                <span className="boy-account__team-name">{row.teamName}</span>
                <span className="boy-account__team-total">
                  {num(row.totalReceived)} طايو
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {editOpen && (
        <EditProfileModal
          data={data}
          onClose={() => setEditOpen(false)}
          onSaved={async () => {
            setEditOpen(false)
            await load()
          }}
        />
      )}
    </div>
  )
}

function EditProfileModal({ data, onClose, onSaved }) {
  const toast = useToast()
  const [form, setForm] = useState({
    full_name: data.full_name || '',
    phone: data.phone || '',
    phone_2: data.phone_2 || '',
    birth_date: data.birth_date ? String(data.birth_date).slice(0, 10) : '',
    zone: data.zone || '',
    address: data.address || '',
    note: data.note || '',
  })
  const [busy, setBusy] = useState(false)
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const save = async () => {
    if (!form.full_name.trim()) return toast.error('الاسم مطلوب.')
    setBusy(true)
    try {
      await BoyMeAPI.updateProfile({
        full_name: form.full_name.trim(),
        phone: form.phone.trim() || null,
        phone_2: form.phone_2.trim() || null,
        birth_date: form.birth_date || null,
        zone: form.zone.trim() || null,
        address: form.address.trim() || null,
        note: form.note.trim() || null,
      })
      toast.success('اتحفظت بياناتك.')
      onSaved?.()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="تعديل بياناتي"
      sub="عدّل اسمك ورقم تليفونك وبياناتك."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button variant="primary" loading={busy} onClick={save}>
            حفظ
          </Button>
        </>
      }
    >
      <div className="stack">
        <Field label="الاسم" htmlFor="boy-name">
          <Input id="boy-name" value={form.full_name} onChange={set('full_name')} />
        </Field>
        <div className="grid-2">
          <Field label="رقم التليفون" htmlFor="boy-phone">
            <Input id="boy-phone" dir="ltr" value={form.phone} onChange={set('phone')} />
          </Field>
          <Field label="رقم تليفون تاني" htmlFor="boy-phone2">
            <Input id="boy-phone2" dir="ltr" value={form.phone_2} onChange={set('phone_2')} />
          </Field>
        </div>
        <div className="grid-2">
          <Field label="تاريخ الميلاد" htmlFor="boy-birth">
            <Input id="boy-birth" type="date" value={form.birth_date} onChange={set('birth_date')} />
          </Field>
          <Field label="المنطقة/الشارع" htmlFor="boy-zone">
            <Input id="boy-zone" value={form.zone} onChange={set('zone')} />
          </Field>
        </div>
        <Field label="العنوان" htmlFor="boy-address">
          <Textarea id="boy-address" rows={2} value={form.address} onChange={set('address')} />
        </Field>
        <Field label="ملاحظات" htmlFor="boy-note">
          <Textarea id="boy-note" rows={2} value={form.note} onChange={set('note')} />
        </Field>
      </div>
    </Modal>
  )
}
