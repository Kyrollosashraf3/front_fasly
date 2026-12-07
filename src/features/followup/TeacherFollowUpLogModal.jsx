import { useEffect, useState } from 'react'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Field, Input, Textarea } from '../../components/ui/Field'
import { todayISO } from '../../lib/format'
import { STATUS_OPTIONS } from './constants'

const TYPES = STATUS_OPTIONS.filter((option) => option.value)

export function TeacherFollowUpLogModal({
  open,
  teacher,
  existing,
  defaultDate,
  saving,
  onSave,
  onClose,
}) {
  const [date, setDate] = useState(defaultDate)
  const [status, setStatus] = useState('')
  const [note, setNote] = useState('')

  useEffect(() => {
    if (!open) return
    setDate(existing?.action_date || defaultDate)
    setStatus(existing?.status || '')
    setNote(existing?.note || '')
  }, [
    open,
    teacher?.assignmentId,
    existing?.id,
    existing?.action_date,
    existing?.note,
    existing?.status,
    defaultDate,
  ])

  if (!teacher) return null

  const submit = async (event) => {
    event.preventDefault()
    if (!status) return
    const saved = await onSave(teacher, {
      action_date: date,
      status,
      note: note.trim(),
      existing,
    })
    if (saved) onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={teacher.fullName}
      sub={existing ? 'تعديل الافتقاد المسجّل' : 'تسجيل افتقاد خادم'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>إلغاء</Button>
          <Button
            type="submit"
            form="teacher-followup-log-form"
            variant="primary"
            loading={saving}
            disabled={!status}
          >
            حفظ
          </Button>
        </>
      }
    >
      <form id="teacher-followup-log-form" onSubmit={submit} className="fu-form">
        <Field label="التاريخ" htmlFor="teacher-fu-date" required>
          <Input
            id="teacher-fu-date"
            type="date"
            value={date}
            max={todayISO()}
            onChange={(event) => setDate(event.target.value)}
          />
        </Field>
        <Field label="طريقة الافتقاد" required>
          <div className="chips" role="group" aria-label="طريقة افتقاد الخادم">
            {TYPES.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`chip${status === option.value ? ' chip--on' : ''}`}
                aria-pressed={status === option.value}
                onClick={() => setStatus(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </Field>
        <Field label="ملاحظات" htmlFor="teacher-fu-note">
          <Textarea
            id="teacher-fu-note"
            rows={3}
            value={note}
            maxLength={500}
            placeholder="إيه اللي اتقال أو اتعمل؟"
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
      </form>
    </Modal>
  )
}
