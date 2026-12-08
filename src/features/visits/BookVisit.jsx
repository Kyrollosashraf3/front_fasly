import { useEffect, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { Button } from '../../components/ui/Button'
import { Field, Input } from '../../components/ui/Field'
import { SearchSelect } from '../../components/ui/SearchSelect'
import { EmptyState, ErrorState, Loading } from '../../components/ui/States'
import { invalidateDirectory } from '../../lib/endpoints'
import { formatTime, formatTimeEnd, todayISO } from '../../lib/format'
import NewPersonFields from './NewPersonFields'
import { EMPTY_NEW_PERSON } from './personForm'
import SlotTimePicker from './SlotTimePicker'
import { useAvailableSlots, usePersonOptions, useVisitBooking, useVisitFathers } from './useVisits'

const DURATIONS = [10, 15, 20, 25, 30]

/** The booking tab: father, day, window, length, who is confessing. */
export default function BookVisit({ onBooked }) {
  const toast = useToast()
  const { personId: myPersonId, classes = [] } = useAuth()
  const fathers = useVisitFathers()
  const personOptions = usePersonOptions()
  const { pending, book } = useVisitBooking()

  const [fatherId, setFatherId] = useState('')
  const [date, setDate] = useState(todayISO())
  const [minutes, setMinutes] = useState(20)
  const [time, setTime] = useState('')
  const [personId, setPersonId] = useState(myPersonId ? String(myPersonId) : '')
  // شخص مش موجود في الجدول: يتكتب هنا ويتحفظ مع الحجز.
  const [mode, setMode] = useState('existing')
  const [newPerson, setNewPerson] = useState(EMPTY_NEW_PERSON)

  const fatherOptions = (fathers.data || []).map((row) => ({
    value: String(row.fatherAssignmentId),
    label: row.fatherName,
  }))

  // One father needs no choice.
  useEffect(() => {
    if (!fatherId && fatherOptions.length === 1) setFatherId(fatherOptions[0].value)
  }, [fatherId, fatherOptions])

  useEffect(() => {
    if (!personId && myPersonId) setPersonId(String(myPersonId))
  }, [personId, myPersonId])

  const available = useAvailableSlots(fatherId, date)
  const windows = available.data || []

  // A new day or a new length invalidates the picked start time.
  useEffect(() => {
    setTime('')
  }, [fatherId, date, minutes])

  const submit = async (event) => {
    event.preventDefault()
    if (!fatherId) return toast.error('اختار الأب أولًا.')
    if (mode === 'existing' && !personId) return toast.error('اختار الشخص اللي هيعترف.')
    if (mode === 'new' && !newPerson.fullName.trim()) {
      return toast.error('اكتب اسم الشخص الجديد.')
    }
    if (!time) return toast.error('اختار وقت البداية.')

    try {
      await book({
        fatherAssignmentId: Number(fatherId),
        ...(mode === 'new'
          ? { newPerson: { ...newPerson, fullName: newPerson.fullName.trim() } }
          : { personId: Number(personId) }),
        visitDate: date,
        visitTime: time,
        minutes,
      })
      if (mode === 'new') invalidateDirectory()
      toast.success('الطلب اتبعت لأبونا')
      onBooked?.()
    } catch (err) {
      if (err?.status === 409) {
        toast.error('الميعاد اتحجز، اختار ميعاد تاني')
        available.refetch()
        setTime('')
      } else {
        toast.error(err)
      }
    }
  }

  if (fathers.loading && !fathers.data) return <Loading label="جارٍ تحميل المواعيد..." />
  if (fathers.error) return <ErrorState error={fathers.error} onRetry={fathers.refetch} />

  const noFathers = !fatherOptions.length

  return (
    <form className="visit-panel" onSubmit={submit}>
      <div className="visit-panel__grid">
        <Field label="الأب" required>
          <SearchSelect
            value={fatherId}
            onChange={setFatherId}
            options={fatherOptions}
            placeholder={noFathers ? 'مفيش أباء متاحين' : 'اختار الأب'}
            disabled={!fatherOptions.length}
            clearable={false}
          />
        </Field>

        <Field label="اليوم" required>
          <Input
            type="date"
            value={date}
            min={todayISO()}
            onChange={(event) => setDate(event.target.value)}
          />
        </Field>

        <Field label="مدة الاعتراف" required>
          <div className="visit-durations">
            {DURATIONS.map((value) => (
              <button
                key={value}
                type="button"
                className={`visit-duration${minutes === value ? ' is-active' : ''}`}
                aria-pressed={minutes === value}
                onClick={() => setMinutes(value)}
              >
                <span dir="ltr">{value}</span> دقيقة
              </button>
            ))}
          </div>
        </Field>
      </div>

      <Field label="الميعاد" required>
        {!fatherId || !date ? (
          <div className="muted small">اختار الأب واليوم عشان نشوف المواعيد المتاحة.</div>
        ) : available.loading && !available.data ? (
          <div className="muted small">جارٍ تحميل المواعيد المتاحة...</div>
        ) : available.error ? (
          <ErrorState error={available.error} onRetry={available.refetch} />
        ) : windows.length === 0 ? (
          <EmptyState
            icon="calendar"
            title="مفيش مواعيد متاحة في اليوم ده"
            message="جرّب يوم تاني، أو كلّم السكرتارية تضيف نافذة جديدة."
            inline
          />
        ) : (
          <>
            <SlotTimePicker
              windows={windows}
              minutes={minutes}
              value={time}
              onChange={setTime}
            />
            {time && (
              <div className="visit-summary">
                الميعاد من <span dir="ltr">{formatTime(time)}</span> لـ{' '}
                <span dir="ltr">{formatTimeEnd(time, minutes)}</span>
              </div>
            )}
          </>
        )}
      </Field>

      <Field
        label="الشخص اللي هيعترف"
        required
        hint={
          mode === 'existing'
            ? !myPersonId
              ? 'حسابك مش مربوط بشخص، اختار الشخص بالاسم.'
              : 'بتقدر تحجز لأي شخص في الشعب، حتى اللي لسه من غير دور.'
            : undefined
        }
      >
        <div className="visit-persontabs" role="tablist" aria-label="شخص موجود أم جديد؟">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'existing'}
            className={`visit-persontab${mode === 'existing' ? ' is-active' : ''}`}
            onClick={() => setMode('existing')}
          >
            شخص موجود
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'new'}
            className={`visit-persontab${mode === 'new' ? ' is-active' : ''}`}
            onClick={() => setMode('new')}
          >
            + شخص جديد
          </button>
        </div>

        {mode === 'existing' ? (
          <SearchSelect
            value={personId}
            onChange={setPersonId}
            options={personOptions}
            placeholder="ابحث بالاسم"
          />
        ) : (
          <NewPersonFields
            value={newPerson}
            onChange={setNewPerson}
            classes={classes}
          />
        )}
      </Field>


      <div className="visit-panel__actions">
        <Button
          type="submit"
          variant="primary"
          loading={pending === 'book'}
          disabled={noFathers || !windows.length}
        >
          احجز
        </Button>
      </div>
    </form>
  )
}
