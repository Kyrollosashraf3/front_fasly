import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useToast } from '../../context/ToastContext'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Field, Textarea } from '../../components/ui/Field'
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

/** حساب الولد: محفظته، حضوره، رحلاته، مسابقاته وبياناته (للقراءة فقط). */
export default function BoyAccountHome() {
  const toast = useToast()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [busyTrip, setBusyTrip] = useState(null)
  const [taskTab, setTaskTab] = useState('pending')
  const [noteOpen, setNoteOpen] = useState(false)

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

  if (loading && !data) return <Loading label="جارٍ تحميل حسابك..." />
  if (error && !data) return <ErrorState error={error} onRetry={load} />
  if (!data) return null

  const wallet = data.wallet || { balance: 0, transactions: [] }
  const attendance = data.attendance || {}
  const trips = data.trips || []
  const pendingTasks = data.pending_tasks || []
  const doneTasks = data.done_tasks || []
  const standings = data.team_standings || []
  const shownTasks = taskTab === 'pending' ? pendingTasks : doneTasks
  const totalSessions = attendance.total_sessions ?? 0

  return (
    <div className="boy-account">
      {/* الترحيب */}
      <section className="boy-account__hello">
        <div>
          <span className="boy-account__hello-label">أهلاً بيك</span>
          <strong className="boy-account__hello-name">{data.full_name || '—'}</strong>
          {data.class_name && <span className="boy-account__hello-class">{data.class_name}</span>}
        </div>
        <span className="boy-account__hello-avatar" aria-hidden="true">
          {(data.full_name || '؟').trim().slice(0, 1)}
        </span>
      </section>

      {/* المحفظة */}
      <section className="boy-account__wallet">
        <div className="boy-account__wallet-top">
          <span className="boy-account__wallet-label">محفظتي · الطايو بتاعي</span>
          <span className="boy-account__wallet-value">
            {num(wallet.balance)} <small>طايو</small>
          </span>
        </div>
        {wallet.transactions.length > 0 ? (
          <ul className="boy-account__tx-list">
            {wallet.transactions.slice(0, 8).map((tx) => (
              <li key={tx.id} className="boy-account__tx">
                <span className={`boy-account__tx-amount${tx.amount < 0 ? ' is-out' : ''}`}>
                  {tx.amount > 0 ? '+' : ''}
                  {num(tx.amount)}
                </span>
                <span className="boy-account__tx-kind">{KIND_LABELS[tx.kind] || tx.kind}</span>
                {tx.note && <span className="boy-account__tx-note">{tx.note}</span>}
                <span className="boy-account__tx-date">{formatDate(tx.createdAt)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="boy-account__wallet-empty">لسه مفيش حركات على محفظتك.</p>
        )}
      </section>

      {/* الحضور والقداس */}
      <section className="boy-account__stats">
        <div className="boy-account__stat">
          <span>نسبة الحضور</span>
          <strong>{attendance.attendance_percent ?? 0}%</strong>
          <small>
            {attendance.present ?? 0} من {totalSessions} جمعة
          </small>
          <div className="boy-account__bar">
            <span style={{ width: `${Math.min(100, attendance.attendance_percent ?? 0)}%` }} />
          </div>
        </div>
        <div className="boy-account__stat">
          <span>نسبة القداس</span>
          <strong>{attendance.liturgy_percent ?? 0}%</strong>
          <small>
            {attendance.liturgy ?? 0} من {totalSessions} جمعة
          </small>
          <div className="boy-account__bar boy-account__bar--gold">
            <span style={{ width: `${Math.min(100, attendance.liturgy_percent ?? 0)}%` }} />
          </div>
        </div>
      </section>

      {/* الأزرار السريعة */}
      <section className="boy-account__quick">
        <Link to="/visits" className="btn btn-primary btn-sm boy-account__quick-btn">
          🕊️ طلب اعتراف
        </Link>
        <Button size="sm" variant="secondary" onClick={() => setNoteOpen(true)}>
          ✍️ اكتب ملاحظتي
        </Button>
        <Link to="/profile" className="btn btn-ghost btn-sm">
          👤 صوري وحسابي
        </Link>
      </section>

      {/* الرحلات */}
      <section className="boy-account__section">
        <h3 className="boy-account__title">🚌 الرحلات المتاحة</h3>
        {trips.length === 0 ? (
          <EmptyState icon="calendar" title="لا توجد رحلات" message="لسه مفيش رحلات معروضة لفصلك." inline />
        ) : (
          <div className="boy-account__cards">
            {trips.map((trip) => (
              <div key={trip.id} className="boy-account__trip">
                <div className="boy-account__trip-info">
                  <strong>{trip.name}</strong>
                  <span className="small muted">
                    التكلفة: {num(trip.cost)} طايو
                    {trip.registered && trip.remaining > 0 ? ` · متبقي ${num(trip.remaining)}` : ''}
                  </span>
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
                    {trip.can_pay_tokens ? 'احجز وادفع بالطايو' : 'الرصيد مش كفاية'}
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* المسابقات */}
      <section className="boy-account__section">
        <div className="boy-account__title-row">
          <h3 className="boy-account__title">🏆 المسابقات</h3>
          <div className="boy-account__tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={taskTab === 'pending'}
              className={`boy-account__tab${taskTab === 'pending' ? ' is-active' : ''}`}
              onClick={() => setTaskTab('pending')}
            >
              لسه ما سمّعتهاش ({pendingTasks.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={taskTab === 'done'}
              className={`boy-account__tab${taskTab === 'done' ? ' is-active' : ''}`}
              onClick={() => setTaskTab('done')}
            >
              سمّعتها ({doneTasks.length})
            </button>
          </div>
        </div>
        {shownTasks.length === 0 ? (
          <EmptyState
            icon="trophy"
            title={taskTab === 'pending' ? 'خلصت كل المسابقات' : 'لسه ما سمّعتش حاجة'}
            message={
              taskTab === 'pending'
                ? 'مفيش مسابقات متبقية.'
                : 'أول ما تسجّل تسميعك هيظهر هنا.'
            }
            inline
          />
        ) : (
          <div className="boy-account__cards">
            {shownTasks.map((task) => (
              <div key={`${task.task_id ?? task.id}-${task.date || ''}`} className="boy-account__trip">
                <div className="boy-account__trip-info">
                  <strong>{task.task_name}</strong>
                  <span className="small muted">
                    المكافأة: {num(task.value)} طايو
                    {task.date ? ` · ${formatDate(task.date, { withDay: false })}` : ''}
                  </span>
                </div>
                <Badge kind={taskTab === 'done' ? 'green' : 'gold'}>
                  {taskTab === 'done' ? 'سمّعتها ✓' : `${num(task.value)} طايو`}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ترتيب الفرق */}
      {standings.length > 0 && (
        <section className="boy-account__section">
          <h3 className="boy-account__title">🚩 ترتيب الفرق</h3>
          <ol className="boy-account__teams">
            {standings.map((row, index) => (
              <li key={row.teamId} className="boy-account__team">
                <span className="boy-account__team-no">{index + 1}</span>
                <span className="boy-account__team-name">{row.teamName}</span>
                <span className="boy-account__team-total">{num(row.totalReceived)} طايو</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* بياناتي — للقراءة فقط */}
      <section className="boy-account__section">
        <div className="boy-account__title-row">
          <h3 className="boy-account__title">📋 بياناتي</h3>
          <Button size="sm" variant="secondary" onClick={() => setNoteOpen(true)}>
            ✍️ اكتب ملاحظتي
          </Button>
        </div>
        <div className="boy-account__data">
          <div><span>الاسم</span><strong>{data.full_name || '—'}</strong></div>
          <div><span>الفصل</span><strong>{data.class_name || '—'}</strong></div>
          <div><span>رقم التليفون</span><strong dir="ltr">{data.phone || '—'}</strong></div>
          <div><span>رقم تليفون تاني</span><strong dir="ltr">{data.phone_2 || '—'}</strong></div>
          <div><span>تاريخ الميلاد</span><strong>{data.birth_date ? formatDate(data.birth_date, { withDay: false }) : '—'}</strong></div>
          <div><span>المنطقة / الشارع</span><strong>{data.zone || '—'}</strong></div>
          <div className="is-wide"><span>العنوان</span><strong>{data.address || '—'}</strong></div>
          <div className="is-wide">
            <span>ملاحظتي</span>
            <strong>{data.note || '—'}</strong>
          </div>
        </div>
        <p className="boy-account__hint">
          بياناتك للعرض فقط. لو محتاج تغيّر رقم تليفونك أو عنوانك أو عيد ميلادك، اكتبها في الملاحظة وهيتابعها معاك أمين الفصل.
        </p>
      </section>

      {noteOpen && (
        <NoteModal
          note={data.note || ''}
          onClose={() => setNoteOpen(false)}
          onSaved={async () => {
            setNoteOpen(false)
            await load()
          }}
        />
      )}
    </div>
  )
}

/** يكتب الولد ملاحظته فقط — مثال: رقم تليفوني الجديد، عنواني الجديد، عيد ميلادي الصح. */
function NoteModal({ note, onClose, onSaved }) {
  const toast = useToast()
  const [text, setText] = useState(note)
  const [busy, setBusy] = useState(false)

  const save = async () => {
    setBusy(true)
    try {
      await BoyMeAPI.updateProfile({ note: text.trim() || null })
      toast.success('اتحفظت ملاحظتك. أمين الفصل هيراجعها.')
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
      title="ملاحظتي"
      sub="اكتب هنا أي تعديل عايز توصله لأمين الفصل."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button variant="primary" loading={busy} onClick={save}>
            حفظ الملاحظة
          </Button>
        </>
      }
    >
      <div className="boy-account__note">
        <Field label="ملاحظتك" hint="مثال: رقم تليفوني الجديد … / عنواني الجديد … / عيد ميلادي الصح …">
          <Textarea
            rows={5}
            maxLength={1000}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={'رقم تليفوني الجديد: 01xxxxxxxxx\nعنواني الجديد: …\nعيد ميلادي الصح: …'}
          />
        </Field>
        <p className="boy-account__hint">
          الملاحظة بس هي اللي بتتعدل من حسابك. باقي البيانات (الاسم، التليفون، العنوان، تاريخ الميلاد) بتبان للقراءة فقط.
        </p>
      </div>
    </Modal>
  )
}
