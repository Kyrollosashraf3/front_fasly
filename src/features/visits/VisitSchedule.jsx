import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { Badge } from '../../components/ui/Badge'
import { Button, IconButton } from '../../components/ui/Button'
import { Checkbox, Field, Input } from '../../components/ui/Field'
import { Icon } from '../../components/ui/Icon'
import { Modal } from '../../components/ui/Modal'
import { SearchSelect } from '../../components/ui/SearchSelect'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { Tabs } from '../../components/ui/Toolbar'
import {
  formatDate,
  formatTime,
  timeToMinutes,
  toISO,
  todayISO,
} from '../../lib/format'
import { useVisitRequests, useVisitSlotActions, useVisitFathers, useVisitSlots } from './useVisits'

const WEEKDAYS = [
  { value: 0, label: 'الأحد' },
  { value: 1, label: 'الاثنين' },
  { value: 2, label: 'الثلاثاء' },
  { value: 3, label: 'الأربعاء' },
  { value: 4, label: 'الخميس' },
  { value: 5, label: 'الجمعة' },
  { value: 6, label: 'السبت' },
]

const dateOf = (iso) => new Date(`${iso}T12:00:00`)

function weekRange(anchor) {
  const start = dateOf(anchor)
  const end = new Date(start)
  end.setDate(start.getDate() + 6)
  return [toISO(start), toISO(end)]
}

function monthRange(anchor) {
  const start = dateOf(anchor)
  const from = new Date(start.getFullYear(), start.getMonth(), 1, 12)
  const to = new Date(start.getFullYear(), start.getMonth() + 1, 0, 12)
  return [toISO(from), toISO(to)]
}

const clock = (value) => String(value ?? '').slice(0, 5)

/** «الجدولة» — the father's windows, week or month at a time. */
export default function VisitSchedule() {
  const toast = useToast()
  const { user, currentRole } = useAuth()
  const fathers = useVisitFathers()
  const { pending, create, update, remove } = useVisitSlotActions()

  const [fatherId, setFatherId] = useState('')
  const [mode, setMode] = useState('week')
  const [anchor, setAnchor] = useState(todayISO())
  const [dialog, setDialog] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [bulkOpen, setBulkOpen] = useState(false)

  const fatherOptions = (fathers.data || []).map((row) => ({
    value: String(row.fatherAssignmentId),
    label: row.fatherName,
  }))

  useEffect(() => {
    if (fatherId || !fatherOptions.length) return
    // A father schedules his own windows only; the API opens his row first.
    const own =
      currentRole === 'abona'
        ? fatherOptions.find((option) => option.label === user?.display_name)
        : null
    setFatherId((own || fatherOptions[0]).value)
  }, [fatherId, fatherOptions, currentRole, user])

  const [dateFrom, dateTo] = mode === 'week' ? weekRange(anchor) : monthRange(anchor)
  const slots = useVisitSlots(fatherId, dateFrom, dateTo)
  const requests = useVisitRequests(
    { fatherId, dateFrom, dateTo },
    { enabled: Boolean(fatherId) },
  )

  // Booked count per slot, from the requests that still hold a place.
  const bookedBySlot = useMemo(() => {
    const map = new Map()
    const active = (requests.data || []).filter(
      (row) => row.status === 'pending' || row.status === 'approved',
    )
    for (const row of slots.data || []) {
      const from = timeToMinutes(row.timeFrom)
      const to = timeToMinutes(row.timeTo)
      const count = active.filter((request) => {
        if (request.visitDate !== row.date) return false
        const start = timeToMinutes(request.visitTime)
        return start != null && start >= from && start < to
      }).length
      map.set(row.id, count)
    }
    return map
  }, [slots.data, requests.data])

  const grouped = useMemo(() => {
    const groups = new Map()
    for (const slot of slots.data || []) {
      if (!groups.has(slot.date)) groups.set(slot.date, [])
      groups.get(slot.date).push(slot)
    }
    return [...groups.entries()]
  }, [slots.data])

  const shift = (weeks) => {
    const d = dateOf(anchor)
    d.setDate(d.getDate() + (mode === 'week' ? weeks * 7 : weeks * 30))
    setAnchor(toISO(d))
  }

  const refresh = () => {
    slots.refetch()
    requests.refetch()
  }

  const saveSlot = async (values) => {
    try {
      if (dialog?.slot) {
        await update(dialog.slot.id, values)
        toast.success('النافذة اتعدلت')
      } else {
        await create(values)
        toast.success('النافذة اتضافت')
      }
      setDialog(null)
      refresh()
    } catch (err) {
      toast.error(err)
    }
  }

  const doDelete = async () => {
    try {
      await remove(deleting.id)
      toast.success('النافذة اتحذفت')
      setDeleting(null)
      refresh()
    } catch (err) {
      // A 409 here names how many requests the window still holds.
      toast.error(err)
      setDeleting(null)
    }
  }

  return (
    <div className="visit-stack">
      <div className="visit-schedule__bar">
        <SearchSelect
          value={fatherId}
          onChange={setFatherId}
          options={fatherOptions}
          placeholder="اختار الأب"
          clearable={false}
          className="visit-filter"
        />
        <Tabs
          value={mode}
          onChange={setMode}
          options={[
            { value: 'week', label: 'أسبوع' },
            { value: 'month', label: 'شهر' },
          ]}
        />
        <div className="visit-range">
          <Button variant="secondary" size="sm" onClick={() => shift(-1)}>
            السابق
          </Button>
          <Input
            type="date"
            value={anchor}
            onChange={(event) => setAnchor(event.target.value || todayISO())}
            aria-label="بداية الفترة"
          />
          <Button variant="secondary" size="sm" onClick={() => shift(1)}>
            التالي
          </Button>
        </div>
        <div className="visit-range__label">
          {formatDate(dateFrom, { withDay: false })} — {formatDate(dateTo, { withDay: false })}
        </div>
        <div className="visit-schedule__actions">
          <Button variant="secondary" onClick={() => setBulkOpen(true)} disabled={!fatherId}>
            أيام متكررة
          </Button>
          <Button
            variant="primary"
            icon="＋"
            onClick={() => setDialog({ slot: null })}
            disabled={!fatherId}
          >
            نافذة جديدة
          </Button>
        </div>
      </div>

      {!fatherId ? (
        <EmptyState icon="calendar" title="اختار الأب" message="اختار الأب عشان نعرض مواعيده." inline />
      ) : slots.loading && !slots.data ? (
        <SkeletonRows rows={4} cols={2} />
      ) : slots.error ? (
        <ErrorState error={slots.error} onRetry={slots.refetch} />
      ) : grouped.length === 0 ? (
        <EmptyState
          icon="calendar"
          title="مفيش نوافذ في الفترة دي"
          message="ضيف نافذة جديدة أو جرّب أسبوع/شهر تاني."
          inline
        />
      ) : (
        <div className="visit-schedule">
          {grouped.map(([date, daySlots]) => (
            <section className="visit-day" key={date}>
              <h3 className="visit-day__title">{formatDate(date)}</h3>
              <div className="visit-day__slots">
                {daySlots.map((slot) => {
                  const booked = bookedBySlot.get(slot.id) || 0
                  return (
                    <div className="visit-slot" key={slot.id}>
                      <div className="visit-slot__time">
                        <span dir="ltr">
                          {formatTime(slot.timeFrom)} — {formatTime(slot.timeTo)}
                        </span>
                      </div>
                      <Badge kind={booked ? 'gold' : 'neutral'}>
                        {booked ? `${booked} طلب محجوز` : 'فاضي'}
                      </Badge>
                      <div className="visit-slot__actions">
                        <IconButton
                          icon={<Icon name="edit" size={16} />}
                          label="تعديل النافذة"
                          onClick={() => setDialog({ slot })}
                        />
                        <IconButton
                          icon={<Icon name="trash" size={16} />}
                          label="حذف النافذة"
                          danger
                          onClick={() => setDeleting(slot)}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {dialog && (
        <SlotDialog
          slot={dialog.slot}
          fatherId={fatherId}
          pending={pending}
          onClose={() => setDialog(null)}
          onSave={saveSlot}
        />
      )}

      {bulkOpen && (
        <BulkSlotDialog
          fatherId={fatherId}
          onClose={() => setBulkOpen(false)}
          onDone={refresh}
        />
      )}

      {deleting && (
        <Modal
          size="sm"
          title="حذف النافذة"
          onClose={() => setDeleting(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setDeleting(null)}>
                رجوع
              </Button>
              <Button variant="solid-danger" loading={pending === 'remove'} onClick={doDelete}>
                حذف
              </Button>
            </>
          }
        >
          <p className="muted">
            هتحذف نافذة يوم {formatDate(deleting.date, { withDay: false })} من{' '}
            <span dir="ltr">{formatTime(deleting.timeFrom)}</span> لـ{' '}
            <span dir="ltr">{formatTime(deleting.timeTo)}</span>. لو فيها طلبات هيرفض السيرفر.
          </p>
        </Modal>
      )}
    </div>
  )
}

function SlotDialog({ slot, fatherId, pending, onClose, onSave }) {
  const [date, setDate] = useState(slot?.date || todayISO())
  const [timeFrom, setTimeFrom] = useState(clock(slot?.timeFrom) || '16:00')
  const [timeTo, setTimeTo] = useState(clock(slot?.timeTo) || '19:00')

  const submit = (event) => {
    event.preventDefault()
    onSave({
      ...(slot ? {} : { fatherAssignmentId: Number(fatherId) }),
      date,
      timeFrom,
      timeTo,
    })
  }

  return (
    <Modal
      title={slot ? 'تعديل النافذة' : 'نافذة جديدة'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" form="slot-form" variant="primary" loading={pending !== ''}>
            حفظ
          </Button>
        </>
      }
    >
      <form id="slot-form" className="visit-form" onSubmit={submit}>
        <div className="visit-form__row">
          <Field label="اليوم" required>
            <Input
              type="date"
              value={date}
              min={slot ? undefined : todayISO()}
              onChange={(event) => setDate(event.target.value)}
            />
          </Field>
          <Field label="من" required>
            <Input
              type="time"
              step="300"
              value={timeFrom}
              onChange={(event) => setTimeFrom(event.target.value)}
            />
          </Field>
          <Field label="إلى" required>
            <Input
              type="time"
              step="300"
              value={timeTo}
              onChange={(event) => setTimeTo(event.target.value)}
            />
          </Field>
        </div>
      </form>
    </Modal>
  )
}

/** Add the same window on chosen weekdays for a number of weeks. */
function BulkSlotDialog({ fatherId, onClose, onDone }) {
  const toast = useToast()
  const { create } = useVisitSlotActions()
  const [days, setDays] = useState([5])
  const [weeks, setWeeks] = useState(4)
  const [timeFrom, setTimeFrom] = useState('16:00')
  const [timeTo, setTimeTo] = useState('19:00')
  const [saving, setSaving] = useState(false)

  const toggleDay = (day) =>
    setDays((current) =>
      current.includes(day) ? current.filter((d) => d !== day) : [...current, day],
    )

  const submit = async () => {
    if (!days.length) return toast.error('اختار يوم واحد على الأقل.')
    if (timeTo <= timeFrom) return toast.error('وقت النهاية لازم يكون بعد البداية.')

    setSaving(true)
    let saved = 0
    let failed = 0
    const base = new Date(`${todayISO()}T12:00:00`)
    base.setDate(base.getDate() - base.getDay())
    try {
      for (let week = 0; week < weeks; week += 1) {
        for (const day of days) {
          const target = new Date(base)
          target.setDate(base.getDate() + week * 7 + day)
          // A day earlier this week is already past — the API would reject it.
          if (toISO(target) < todayISO()) continue
          try {
            await create({
              fatherAssignmentId: Number(fatherId),
              date: toISO(target),
              timeFrom,
              timeTo,
            })
            saved += 1
          } catch {
            failed += 1
          }
        }
      }
    } finally {
      setSaving(false)
    }

    if (saved) toast.success(`اتضافت ${saved} نافذة${failed ? `، وفشلت ${failed}` : ''}`)
    else toast.error('مفيش نوافذ اتضافت. راجع الأيام والأوقات.')
    onDone?.()
    onClose?.()
  }

  return (
    <Modal
      title="إضافة أيام متكررة"
      sub="نفس النافذة على أيام الأسبوع لعدد أسابيع"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button variant="primary" loading={saving} onClick={submit}>
            إضافة
          </Button>
        </>
      }
    >
      <div className="visit-form">
        <Field label="أيام الأسبوع" required>
          <div className="visit-weekdays">
            {WEEKDAYS.map((day) => (
              <Checkbox
                key={day.value}
                label={day.label}
                checked={days.includes(day.value)}
                onChange={() => toggleDay(day.value)}
              />
            ))}
          </div>
        </Field>
        <div className="visit-form__row">
          <Field label="عدد الأسابيع" required>
            <Input
              type="number"
              min={1}
              max={12}
              value={weeks}
              onChange={(event) => setWeeks(Number(event.target.value) || 1)}
            />
          </Field>
          <Field label="من" required>
            <Input type="time" step="300" value={timeFrom} onChange={(e) => setTimeFrom(e.target.value)} />
          </Field>
          <Field label="إلى" required>
            <Input type="time" step="300" value={timeTo} onChange={(e) => setTimeTo(e.target.value)} />
          </Field>
        </div>
        <div className="muted small">
          كل يوم هيتبعت كطلب لوحده، وهتشوف ملخص بعد الحفظ. الأوقات بتتضاف من بداية الأسبوع
          الحالي.
        </div>
      </div>
    </Modal>
  )
}
