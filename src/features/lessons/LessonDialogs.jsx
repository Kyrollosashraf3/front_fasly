import { useMemo, useState } from 'react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Field, Input, Textarea } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { SearchSelect } from '../../components/ui/SearchSelect'
import { EmptyState } from '../../components/ui/States'
import { useToast } from '../../context/ToastContext'
import { formatDayShort, formatMinutes, nextMeetingISO } from '../../lib/format'
import { LessonExcelAPI } from '../../lib/endpoints'
import TypePicker from './TypePicker'
import { useAssignmentActions, useClassTeachers, useLessonActions, useMissionActions } from './useLessons'

/** A small yes/no dialog; `onConfirm` may throw (the caller toasts). */
export function ConfirmDialog({
  title,
  message,
  confirmLabel = 'تأكيد',
  danger = true,
  onConfirm,
  onClose,
}) {
  const [busy, setBusy] = useState(false)
  const confirm = async () => {
    setBusy(true)
    try {
      const result = await onConfirm()
      if (result !== false) onClose()
    } catch {
      /* the caller already showed the reason */
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      size="sm"
      title={title}
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            إلغاء
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            loading={busy}
            onClick={confirm}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {message && <p className="muted">{message}</p>}
    </Modal>
  )
}

/** Change one plan row's date and duration. */
export function EditAssignmentDialog({ assignId, date, minutes, onClose, onSaved }) {
  const toast = useToast()
  const { pending, update } = useAssignmentActions()
  const [value, setValue] = useState(date || '')
  const [mins, setMins] = useState(minutes ?? '')

  const submit = async (event) => {
    event.preventDefault()
    if (!value) {
      toast.error('اختار التاريخ.')
      return
    }
    try {
      await update(assignId, {
        date: value,
        minutes: mins === '' ? null : Number(mins),
      })
      toast.success('اتعدل التوزيع.')
      onSaved?.()
      onClose()
    } catch (err) {
      if (err?.status === 409) toast.error('الفقرة دي موجودة في اليوم ده')
      else toast.error(err)
    }
  }

  return (
    <Modal
      title="تعديل الفقرة"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending === 'update'}>
            إلغاء
          </Button>
          <Button
            type="submit"
            form="lesson-assign-form"
            variant="primary"
            loading={pending === 'update'}
          >
            حفظ
          </Button>
        </>
      }
    >
      <form id="lesson-assign-form" className="lessons-form" onSubmit={submit}>
        <div className="lessons-form__row">
          <Field label="التاريخ" required>
            <Input
              type="date"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              required
            />
          </Field>
          <Field label="المدة (دقايق)">
            <Input
              type="number"
              min="1"
              inputMode="numeric"
              value={mins}
              onChange={(event) => setMins(event.target.value)}
              placeholder="مدة الفقرة"
            />
          </Field>
        </div>
      </form>
    </Modal>
  )
}

/** Pick the servants responsible for one assignment (replaces the set). */
export function ServantsDialog({ assignId, classId, missions = [], onClose, onSaved }) {
  const toast = useToast()
  const teachers = useClassTeachers(classId)
  const { pending, replace } = useMissionActions()
  const [selected, setSelected] = useState(() =>
    missions
      .filter((mission) => mission.teacherAssignmentId != null)
      .map((mission) => ({
        id: String(mission.teacherAssignmentId),
        name: mission.teacherName || `#${mission.teacherAssignmentId}`,
      })),
  )

  const options = useMemo(
    () =>
      (teachers.data || []).map((row) => ({
        value: String(row.assignmentId),
        label: row.fullName,
        hint: row.className || 'خادم',
      })),
    [teachers.data],
  )

  const add = (teacherAssignmentId) => {
    if (!teacherAssignmentId) return
    const option = options.find((row) => row.value === String(teacherAssignmentId))
    if (!option) return
    setSelected((current) =>
      current.some((row) => row.id === option.value)
        ? current
        : [...current, { id: option.value, name: option.label }],
    )
  }

  const remove = (id) => setSelected((current) => current.filter((row) => row.id !== id))

  const save = async () => {
    try {
      await replace(assignId, selected.map((row) => Number(row.id)))
      toast.success('اتحفظت مهام الفقرة.')
      onSaved?.()
      onClose()
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <Modal
      title="خدام الفقرة"
      sub="كل الخدام المختارين مسؤولين عن الفقرة دي."
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending === 'missions'}>
            إلغاء
          </Button>
          <Button variant="primary" loading={pending === 'missions'} onClick={save}>
            حفظ
          </Button>
        </>
      }
    >
      <div className="lessons-form">
        {teachers.error ? (
          <EmptyState
            icon="alert"
            title="تعذر تحميل الخدام"
            message={teachers.error?.message || 'حاول تاني.'}
            inline
          />
        ) : (teachers.data || []).length === 0 && !teachers.loading ? (
          <EmptyState
            icon="servant"
            title="مفيش خدام في الفصل ده"
            message="ضيف الخدام من دليل الشعب الأول."
            inline
          />
        ) : (
          <Field label="ضيف خادم" hint="تختار واحد في المرة، وتقدر تشيله من الشرائح">
            <SearchSelect
              value=""
              onChange={add}
              options={options}
              placeholder={teachers.loading ? 'بيحمّل...' : 'ابحث عن خادم...'}
              clearable={false}
              disabled={teachers.loading}
            />
          </Field>
        )}

        <div className="lessons-chips" aria-label="الخدام المختارين">
          {selected.length === 0 ? (
            <span className="muted small">مفيش خدام مختارين — الفقرة من غير خادم.</span>
          ) : (
            selected.map((row) => (
              <span key={row.id} className="lessons-chip">
                {row.name}
                <button
                  type="button"
                  aria-label={`شيل ${row.name}`}
                  onClick={() => remove(row.id)}
                >
                  ✕
                </button>
              </span>
            ))
          )}
        </div>
      </div>
    </Modal>
  )
}

/** Add a one-off lesson straight to a class plan. */export function ExtraLessonDialog({ classes = [], defaultClassId, onClose, onSaved }) {
  const toast = useToast()
  const { pending, create } = useLessonActions()
  const [type, setType] = useState('')
  const [address, setAddress] = useState('')
  const [description, setDescription] = useState('')
  const [minutes, setMinutes] = useState('')
  const [date, setDate] = useState(nextMeetingISO())
  const [classIds, setClassIds] = useState(() =>
    defaultClassId ? [String(defaultClassId)] : [],
  )
  const singleClassId = classIds.length === 1 ? classIds[0] : ''
  const teachers = useClassTeachers(singleClassId)
  const [teacherIds, setTeacherIds] = useState([])

  const teacherOptions = useMemo(
    () =>
      (teachers.data || []).map((row) => ({
        value: String(row.assignmentId),
        label: row.fullName,
        hint: row.className || 'خادم',
      })),
    [teachers.data],
  )

  const toggleClass = (id) => {
    const key = String(id)
    setClassIds((current) =>
      current.includes(key) ? current.filter((row) => row !== key) : [...current, key],
    )
    setTeacherIds([])
  }

  const addTeacher = (value) => {
    if (!value) return
    const option = teacherOptions.find((row) => row.value === String(value))
    if (!option) return
    setTeacherIds((current) =>
      current.some((row) => row.id === option.value)
        ? current
        : [...current, { id: option.value, name: option.label }],
    )
  }

  const submit = async (event) => {
    event.preventDefault()
    if (!type.trim()) return toast.error('اختار نوع الفقرة.')
    if (!address.trim()) return toast.error('اكتب عنوان الفقرة.')
    if (classIds.length === 0) return toast.error('اختار فصل واحد على الأقل.')
    if (!date) return toast.error('اختار تاريخ الفقرة.')
    try {
      await create({
        kind: 'once',
        type: type.trim(),
        address: address.trim(),
        description: description.trim() || undefined,
        minutes: minutes === '' ? undefined : Number(minutes),
        teacherIds: teacherIds.map((row) => Number(row.id)),
        assignments: classIds.map((classId) => ({ classId: Number(classId), date })),
      })
      toast.success('الفقرة الإضافية اتضافت.')
      onSaved?.()
      onClose()
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <Modal
      title="فقرة إضافية"
      sub="فقرة مرة واحدة في أسبوع معيّن، مش متكررة."
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending === 'create'}>
            إلغاء
          </Button>
          <Button
            type="submit"
            form="extra-lesson-form"
            variant="primary"
            loading={pending === 'create'}
          >
            ضيف الفقرة
          </Button>
        </>
      }
    >
      <form id="extra-lesson-form" className="lessons-form" onSubmit={submit}>
        <TypePicker value={type} onChange={setType} />
        <Field label="العنوان" required>
          <Input
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            placeholder="مثال: توزيع هدايا عيد الميلاد"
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
        <div className="lessons-form__row">
          <Field label="المدة (دقايق)" hint="اختياري">
            <Input
              type="number"
              min="1"
              inputMode="numeric"
              value={minutes}
              onChange={(event) => setMinutes(event.target.value)}
            />
          </Field>
          <Field label="التاريخ" required>
            <Input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              required
            />
          </Field>
        </div>

        {classes.length > 1 && (
          <Field label="الفصول" required hint="تقدر تختار أكتر من فصل">
            <div className="lessons-chips">
              {classes.map((cls) => {
                const on = classIds.includes(String(cls.id))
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
              })}
            </div>
          </Field>
        )}

        {singleClassId && (
          <Field label="الخدام" hint="اختياري — تقدر تحددهم بعدين من الخطة">
            <SearchSelect
              value=""
              onChange={addTeacher}
              options={teacherOptions}
              placeholder={teachers.loading ? 'بيحمّل...' : 'ابحث عن خادم...'}
              clearable={false}
            />
          </Field>
        )}
        {singleClassId && teacherIds.length > 0 && (
          <div className="lessons-chips">
            {teacherIds.map((row) => (
              <span key={row.id} className="lessons-chip">
                {row.name}
                <button
                  type="button"
                  aria-label={`شيل ${row.name}`}
                  onClick={() =>
                    setTeacherIds((current) => current.filter((item) => item.id !== row.id))
                  }
                >
                  ✕
                </button>
              </span>
            ))}
          </div>
        )}

        {classIds.length > 0 && (
          <p className="lessons-hint">
            هتظهر في خطة {classIds.length > 1 ? 'الفصول دي' : 'الفصل ده'} يوم{' '}
            <span dir="ltr">{formatDayShort(date)}</span>
            {minutes ? ` — ${formatMinutes(minutes)}` : ''}.
          </p>
        )}
        {type && (
          <div className="lessons-hint">
            <Badge kind="blue">مرة واحدة</Badge>
          </div>
        )}
      </form>
    </Modal>
  )
}

/**
 * ImportAssignmentsDialog — رفع شيت التوزيعات وإضافة أسطره.
 *
 * النموذج بيتنزّل من جوه الديالوج نفسه، وكل سطر بيتحقق قبل ما يتكتب،
 * فالرد بيقول: كام سطر اتضاف، كام واحد موجود بالفعل، وكام سطر غلط وليه.
 */
export function ImportAssignmentsDialog({ onClose, onSaved }) {
  const toast = useToast()
  const { pending, importFile } = useAssignmentActions()
  const [file, setFile] = useState(null)
  const [result, setResult] = useState(null)
  const [downloading, setDownloading] = useState(false)
  const busy = pending === 'import'

  const downloadTemplate = async () => {
    setDownloading(true)
    try {
      await LessonExcelAPI.template()
    } catch (err) {
      toast.error(err)
    } finally {
      setDownloading(false)
    }
  }

  const upload = async () => {
    if (!file) {
      toast.error('اختار ملف الإكسيل الأول.')
      return
    }
    try {
      const data = await importFile(file)
      setResult(data)
      onSaved?.()
      if (data?.summary?.created > 0) {
        toast.success(`اتضاف ${data.summary.created} توزيع.`)
      } else {
        toast.error('مفيش توزيع جديد اتضاف.')
      }
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <Modal
      title="رفع توزيعات من إكسيل"
      sub="صف واحد = فقرة في فصل في يوم. النموذج فيه الشرح وقوائم الفقرات والفصول."
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            {result ? 'قفل' : 'إلغاء'}
          </Button>
          <Button variant="primary" loading={busy} onClick={upload} disabled={!file}>
            ارفع وضيف
          </Button>
        </>
      }
    >
      <div className="lessons-form">
        <div className="lessons-import-head">
          <p className="muted small">
            لسه معندكش ملف؟ نزّل النموذج، املاه، وبعدين ارفعه هنا.
          </p>
          <Button
            variant="secondary"
            size="sm"
            loading={downloading}
            onClick={downloadTemplate}
          >
            نزّل النموذج
          </Button>
        </div>

        <Field label="ملف الإكسيل" required hint="xlsx أو xlsm">
          <input
            type="file"
            className="lessons-file"
            accept=".xlsx,.xlsm"
            disabled={busy}
            onChange={(event) => {
              setFile(event.target.files?.[0] || null)
              setResult(null)
            }}
          />
        </Field>

        {result && (
          <div className="lessons-import-result">
            <div className="lessons-import-stats">
              <span>
                اتضاف <b>{result.summary?.created ?? 0}</b>
              </span>
              <span>
                موجود قبل كده <b>{result.summary?.skipped ?? 0}</b>
              </span>
              <span>
                سطور غلط <b>{result.summary?.errors ?? 0}</b>
              </span>
              <span className="muted">من {result.summary?.rows ?? 0} سطر</span>
            </div>

            {(result.errors || []).length > 0 && (
              <div className="lessons-import-errors">
                <h4>السطور اللي مترفضتش</h4>
                <ul>
                  {result.errors.map((row) => (
                    <li key={`${row.row}-${row.reason}`}>
                      <span className="lessons-import-row">سطر {row.row}</span>
                      {row.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {(result.skipped || []).length > 0 && (
              <p className="muted small">
                التوزيعات الموجودة بالفعل اتسابت زي ما هي ومتكررتش.
              </p>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}
