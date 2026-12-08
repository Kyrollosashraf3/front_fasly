import { useMemo, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { Button } from '../../components/ui/Button'
import { Input, Textarea } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { ContactActions } from '../../components/ui/ContactActions'
import { useQuery } from '../../hooks'
import { AssignmentAPI, ClassAPI, FollowUpAPI, PersonAPI } from '../../lib/endpoints'
import { todayISO } from '../../lib/format'
import { STATUS_OPTIONS } from './constants'

const TYPES = STATUS_OPTIONS.filter((o) => o.value)
const SUBJECT_ROLES = ['user', 'teacher', 'admin']

/**
 * AbonaFollowUpDialog — أبونا بيفتقد أي شخص في كنيسته، في أي فصل.
 *
 * نفس طريقة افتقاد الأولاد/الخدام (تاريخ + طريقة + ملاحظة)، بس الشخص بيتختار
 * من دليل الشعب كله بدل ما يكون محدود بفصل.
 */
export function AbonaFollowUpDialog({ onClose }) {
  const toast = useToast()
  const { activeAssignment } = useAuth()
  const people = useQuery(() => PersonAPI.directory(), [])
  const classes = useQuery(() => ClassAPI.list(), [])

  const [search, setSearch] = useState('')
  const [person, setPerson] = useState(null)
  const [date, setDate] = useState(todayISO())
  const [status, setStatus] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const classNames = useMemo(() => {
    const map = new Map()
    for (const row of classes.data || []) map.set(row.id, row.name)
    return map
  }, [classes.data])

  const options = useMemo(() => {
    const rows = people.data || []
    const term = search.trim()
    const hit = term ? rows.filter((row) => (row.fullName || '').includes(term)) : rows
    return hit.slice(0, 40)
  }, [people.data, search])

  const save = async (event) => {
    event.preventDefault()
    if (!person) return toast.error('اختار الشخص اللي هتفتقده.')
    if (!status) return toast.error('اختار طريقة الافتقاد.')
    setBusy(true)
    try {
      const assignments = await AssignmentAPI.list()
      const mine = assignments.filter((row) => String(row.personId) === String(person.personId))
      const subject = mine.find((row) => SUBJECT_ROLES.includes(row.roleName)) || mine[0]
      if (!subject) {
        toast.error('الشخص ده ملوش تعيين في الكنيسة، فمش هينفع يتسجل له افتقاد.')
        return
      }
      await FollowUpAPI.create({
        teacherAssignmentId: activeAssignment?.id,
        boyAssignmentId: subject.assignmentId,
        status,
        date,
        note: note.trim(),
      })
      toast.success('الافتقاد اتسجل')
      onClose?.()
    } catch (err) {
      toast.error(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title="تسجيل افتقاد"
      sub="أي شخص في الكنيسة — أي فصل"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button
            type="submit"
            form="abona-followup-form"
            variant="primary"
            loading={busy}
            disabled={!person || !status}
          >
            حفظ
          </Button>
        </>
      }
    >
      <form id="abona-followup-form" className="fu-form" onSubmit={save}>
        {person ? (
          <div className="followup-pick__selected">
            <div>
              <div className="followup-pick__name">{person.fullName}</div>
              <div className="muted small">
                {(person.classIds || [])
                  .map((id) => classNames.get(id) || `فصل ${id}`)
                  .join(' · ') || 'بدون فصل'}
              </div>
            </div>
            <ContactActions phone={person.phone} />
            <Button
              variant="secondary"
              size="sm"
              type="button"
              onClick={() => setPerson(null)}
            >
              تغيير
            </Button>
          </div>
        ) : (
          <>
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="ابحث بالاسم في كل الشعب..."
              aria-label="بحث عن شخص"
            />
            <div className="followup-pick">
              {people.loading && !people.data ? (
                <p className="muted small">جارٍ تحميل الشعب...</p>
              ) : options.length === 0 ? (
                <p className="muted small">مفيش حد بالاسم ده.</p>
              ) : (
                options.map((row) => (
                  <button
                    key={row.personId}
                    type="button"
                    className="followup-pick__row"
                    onClick={() => setPerson(row)}
                  >
                    <span>{row.fullName}</span>
                    <span className="muted small">
                      {(row.classIds || [])
                        .map((id) => classNames.get(id) || `فصل ${id}`)
                        .join(' · ') || 'بدون فصل'}
                    </span>
                    <ContactActions phone={row.phone} />
                  </button>
                ))
              )}
            </div>
          </>
        )}

        <label className="stack-tight">
          <span className="muted small">التاريخ</span>
          <Input
            type="date"
            value={date}
            max={todayISO()}
            onChange={(event) => setDate(event.target.value)}
          />
        </label>

        <div className="chips" role="group" aria-label="طريقة الافتقاد">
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

        <Textarea
          rows={3}
          maxLength={500}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="إيه اللي اتقال أو اتعمل؟"
          aria-label="ملاحظات الافتقاد"
        />
      </form>
    </Modal>
  )
}

export default AbonaFollowUpDialog
