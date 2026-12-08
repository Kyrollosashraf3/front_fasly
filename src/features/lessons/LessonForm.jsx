import { useMemo, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { Button } from '../../components/ui/Button'
import { Field, Input, Textarea } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { nextMeetingISO, WEEKDAY_NAMES } from '../../lib/format'
import TypePicker from './TypePicker'
import { useLessonActions } from './useLessons'

const KIND_OPTIONS = [
  {
    value: 'constant',
    label: 'ثابتة',
    desc: 'بتتكرر كل أسبوع في نفس اليوم، والباك بيوزعها لوحده على الفصول.',
  },
  {
    value: 'dynamic',
    label: 'متحركة',
    desc: 'فقرة في المكتبة توزّعها انت على فصول وتواريخ. التوزيع اختياري.',
  },
  {
    value: 'once',
    label: 'مرة واحدة',
    desc: 'فقرة ليوم واحد بس في فصل أو أكتر؛ مش بتتكرر.',
  },
]

function emptyRow() {
  return { date: nextMeetingISO(), minutes: '' }
}

/**
 * LessonForm — create a library lesson, or edit one.
 *
 * Distribution lives in the same form for a new dynamic/once lesson: pick the
 * classes once, or switch to per-class dates/durations.
 */
export default function LessonForm({ lesson, onClose, onSaved }) {
  const toast = useToast()
  const { classes, classLabel } = useAuth()
  const editing = Boolean(lesson)
  const { pending, create, update } = useLessonActions()

  const [kind, setKind] = useState(lesson?.kind || 'dynamic')
  const [type, setType] = useState(lesson?.type || '')
  const [address, setAddress] = useState(lesson?.address || '')
  const [description, setDescription] = useState(lesson?.description || '')
  const [reference, setReference] = useState(lesson?.reference || '')
  const [minutes, setMinutes] = useState(lesson?.minutes ?? '')
  const [sortOrder, setSortOrder] = useState(
    lesson?.sortOrder ?? (lesson?.kind === 'constant' ? 0 : 100),
  )
  const [weekday, setWeekday] = useState(lesson?.weekday ?? 5)

  const [classIds, setClassIds] = useState([])
  const [perClass, setPerClass] = useState(false)
  const [shared, setShared] = useState(emptyRow)
  const [rows, setRows] = useState({})

  const chosen = useMemo(() => classIds.map(String), [classIds])

  const toggleClass = (id) => {
    const key = String(id)
    setClassIds((current) =>
      current.includes(key) ? current.filter((row) => row !== key) : [...current, key],
    )
    setRows((current) =>
      current[key] ? current : { ...current, [key]: emptyRow() },
    )
  }

  const setRow = (id, patch) =>
    setRows((current) => ({
      ...current,
      [id]: { ...(current[id] || emptyRow()), ...patch },
    }))

  const submit = async (event) => {
    event.preventDefault()
    if (!type.trim()) return toast.error('اختار نوع الفقرة.')
    if (!address.trim()) return toast.error('اكتب عنوان الفقرة.')

    if (editing) {
      try {
        await update(lesson.id, {
          type: type.trim(),
          address: address.trim(),
          description: description.trim(),
          reference: reference.trim(),
          minutes: minutes === '' ? null : Number(minutes),
          sortOrder: Number(sortOrder) || 0,
          ...(kind === 'constant' ? { weekday: Number(weekday) } : {}),
        })
        toast.success('اتعدلت الفقرة.')
        onSaved?.()
        onClose()
      } catch (err) {
        toast.error(err)
      }
      return
    }

    if (kind === 'once' && classIds.length === 0) {
      return toast.error('فقرة مرة واحدة لازم يكون لها فصل واحد على الأقل.')
    }

    const assignments = classIds.map((classId) => {
      const row = perClass ? rows[classId] || emptyRow() : shared
      return {
        classId: Number(classId),
        date: row.date,
        minutes: row.minutes === '' ? undefined : Number(row.minutes),
      }
    })
    if (assignments.some((row) => !row.date)) {
      return toast.error('حدد تاريخ كل توزيع.')
    }
    if (
      assignments.length > 0 &&
      minutes === '' &&
      assignments.every((row) => row.minutes === undefined)
    ) {
      return toast.error('اكتب المدة المقترحة أو مدة التوزيع.')
    }

    try {
      await create({
        kind,
        type: type.trim(),
        address: address.trim(),
        description: description.trim() || undefined,
        reference: reference.trim() || undefined,
        minutes: minutes === '' ? undefined : Number(minutes),
        sortOrder: Number(sortOrder) || 0,
        ...(kind === 'constant' ? { weekday: Number(weekday) } : {}),
        assignments: kind === 'constant' ? [] : assignments,
      })
      toast.success('الفقرة اتحفظت.')
      onSaved?.()
      onClose()
    } catch (err) {
      toast.error(err)
    }
  }

  const busy = pending === 'create' || pending === 'update'

  return (
    <Modal
      size="lg"
      title={editing ? 'تعديل الفقرة' : 'فقرة جديدة'}
      sub={editing ? 'النوع مش بيتغير بعد الإنشاء.' : 'اختار النوع وأول توزيع للفقرة.'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            إلغاء
          </Button>
          <Button
            type="submit"
            form="lesson-form"
            variant="primary"
            loading={busy}
          >
            {editing ? 'حفظ التعديل' : 'حفظ الفقرة'}
          </Button>
        </>
      }
    >
      <form id="lesson-form" className="lessons-form" onSubmit={submit}>
        {!editing && (
          <div className="lessons-kinds" role="radiogroup" aria-label="نوع الفقرة">
            {KIND_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={kind === option.value}
                className={`lessons-kind${kind === option.value ? ' is-on' : ''}`}
                onClick={() => setKind(option.value)}
              >
                <strong>{option.label}</strong>
                <span>{option.desc}</span>
              </button>
            ))}
          </div>
        )}

        <div className="lessons-form__row">
          <TypePicker value={type} onChange={setType} />
          <Field label="المدة المقترحة (دقايق)" hint="اختياري — بتتملا للتوزيعات">
            <Input
              type="number"
              min="1"
              inputMode="numeric"
              value={minutes}
              onChange={(event) => setMinutes(event.target.value)}
            />
          </Field>
        </div>

        <Field label="العنوان" required>
          <Input
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            placeholder="مثال: إنجيل متى أصحاح 5"
            maxLength={500}
          />
        </Field>

        <Field label="وصف" hint="اختياري">
          <Textarea
            rows={2}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>

        <Field label="المصدر" hint="اختياري">
          <Input
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            placeholder="مثال: كتاب الطقس"
            maxLength={255}
          />
        </Field>

        {kind === 'constant' && (
          <div className="lessons-form__row">
            <Field label="يوم الاجتماع" required>
              <select
                className="select"
                value={weekday}
                onChange={(event) => setWeekday(event.target.value)}
              >
                {Object.entries(WEEKDAY_NAMES).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="الترتيب" hint="مثال: 10 صلاة، 20 ترانيم">
              <Input
                type="number"
                value={sortOrder}
                onChange={(event) => setSortOrder(event.target.value)}
              />
            </Field>
          </div>
        )}

        {kind !== 'constant' && !editing && (
          <div className="lessons-dist">
            <div className="lessons-dist__head">
              <strong>التوزيع على الفصول</strong>
              <span className="muted small">
                {kind === 'dynamic'
                  ? 'اختياري — تقدر تحفظها في المكتبة وتوزّعها بعدين.'
                  : 'لازم فصل واحد على الأقل.'}
              </span>
            </div>

            <div className="lessons-chips">
              {classes.length === 0 ? (
                <span className="muted small">مفيش فصول متاحة لك.</span>
              ) : (
                classes.map((cls) => {
                  const on = chosen.includes(String(cls.id))
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      className={`lessons-chip${on ? ' is-on' : ''}`}
                      aria-pressed={on}
                      onClick={() => toggleClass(cls.id)}
                    >
                      {cls.name}
                    </button>
                  )
                })
              )}
            </div>

            {classIds.length > 0 && (
              <>
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={perClass}
                    onChange={(event) => setPerClass(event.target.checked)}
                  />
                  <span>تخصيص لكل فصل</span>
                </label>

                {perClass ? (
                  <div className="lessons-assignrows">
                    {classIds.map((classId) => (
                      <div className="lessons-assignrow" key={classId}>
                        <strong>{classLabel(classId)}</strong>
                        <Input
                          type="date"
                          value={(rows[classId] || emptyRow()).date}
                          onChange={(event) =>
                            setRow(classId, { date: event.target.value })
                          }
                          aria-label={`تاريخ ${classLabel(classId)}`}
                        />
                        <Input
                          type="number"
                          min="1"
                          inputMode="numeric"
                          placeholder="المدة"
                          value={(rows[classId] || emptyRow()).minutes}
                          onChange={(event) =>
                            setRow(classId, { minutes: event.target.value })
                          }
                          aria-label={`مدة ${classLabel(classId)}`}
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="lessons-form__row">
                    <Field label="تاريخ التوزيع" required>
                      <Input
                        type="date"
                        value={shared.date}
                        onChange={(event) =>
                          setShared((current) => ({ ...current, date: event.target.value }))
                        }
                      />
                    </Field>
                    <Field label="مدة التوزيع" hint="اختياري">
                      <Input
                        type="number"
                        min="1"
                        inputMode="numeric"
                        value={shared.minutes}
                        onChange={(event) =>
                          setShared((current) => ({
                            ...current,
                            minutes: event.target.value,
                          }))
                        }
                      />
                    </Field>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </form>
    </Modal>
  )
}
