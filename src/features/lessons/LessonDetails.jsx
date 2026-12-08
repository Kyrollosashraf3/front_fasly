import { useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Field, Input } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { Table } from '../../components/ui/Table'
import { LessonAPI } from '../../lib/endpoints'
import {
  formatDayShort,
  formatMinutes,
  nextMeetingISO,
  weekdayName,
} from '../../lib/format'
import { ConfirmDialog, EditAssignmentDialog } from './LessonDialogs'
import { useAssignmentActions, useLessonActions } from './useLessons'

const KIND_META = {
  constant: { label: 'ثابتة', badge: 'gold' },
  dynamic: { label: 'متحركة', badge: 'navy' },
  once: { label: 'مرة واحدة', badge: 'blue' },
}

/** One lesson's file: details, its distributions, and the library actions. */
export default function LessonDetails({ lesson, onClose, onEdit, onSaved }) {
  const toast = useToast()
  const { can, classes, classLabel } = useAuth()
  const writeLessons = can.writeLessons()
  const [current, setCurrent] = useState(lesson)
  const { pending, update, remove } = useLessonActions()
  const { pending: assignPending, add, remove: removeAssign } = useAssignmentActions()

  const [dialog, setDialog] = useState(null)
  const [addOpen, setAddOpen] = useState(false)
  const [addClassIds, setAddClassIds] = useState([])
  const [addDate, setAddDate] = useState(nextMeetingISO())
  const [addMinutes, setAddMinutes] = useState('')

  const kind = KIND_META[current.kind] || KIND_META.dynamic
  const canDeleteLesson = !(current.kind === 'constant' && current.assignments.length > 0)

  const refresh = async () => {
    try {
      setCurrent(await LessonAPI.get(current.id))
    } catch {
      /* the caller already refreshed the list */
    }
  }

  const afterChange = () => {
    onSaved?.()
    refresh()
  }

  const toggleActive = async () => {
    try {
      const saved = await update(current.id, { isActive: !current.isActive })
      setCurrent(saved)
      toast.success(saved.isActive ? 'الفقرة رجعت تشتغل.' : 'الفقرة اتوقفت.')
      onSaved?.()
      return true
    } catch (err) {
      toast.error(err)
      return false
    }
  }

  const deleteLesson = async () => {
    try {
      await remove(current.id)
      toast.success('الفقرة اتحذفت.')
      onSaved?.()
      onClose()
      return true
    } catch (err) {
      if (err?.status === 409) toast.error('الفقرة عليها خدام — شيل المهام الأول.')
      else toast.error(err)
      return false
    }
  }

  const deleteAssignment = async (assignment, force = false) => {
    try {
      await removeAssign(assignment.id, force)
      setCurrent((prev) => ({
        ...prev,
        assignments: prev.assignments.filter((row) => row.id !== assignment.id),
      }))
      toast.success('اتحذف التوزيع.')
      onSaved?.()
      return true
    } catch (err) {
      if (err?.status === 409 && !force) {
        toast.error('التوزيع عليه خدام — تقدر تحذفه معاهم.')
        setDialog({ type: 'force', assignment })
      } else {
        toast.error(err)
      }
      return false
    }
  }

  const submitAdd = async () => {
    if (addClassIds.length === 0) return toast.error('اختار فصل واحد على الأقل.')
    if (!addDate) return toast.error('اختار التاريخ.')
    try {
      const result = await add(
        current.id,
        addClassIds.map((classId) => ({
          classId: Number(classId),
          date: addDate,
          minutes: addMinutes === '' ? undefined : Number(addMinutes),
        })),
      )
      if (result.created.length) {
        setCurrent((prev) => ({
          ...prev,
          assignments: [...prev.assignments, ...result.created],
        }))
        toast.success(`${result.created.length} توزيع اتضاف.`)
      }
      if (result.skipped.length) {
        toast.error(`${result.skipped.length} توزيع كان موجود قبل كده واتجاهل.`)
      }
      setAddOpen(false)
      setAddClassIds([])
      setAddMinutes('')
      onSaved?.()
    } catch (err) {
      toast.error(err)
    }
  }

  const toggleAddClass = (id) => {
    const key = String(id)
    setAddClassIds((currentIds) =>
      currentIds.includes(key)
        ? currentIds.filter((row) => row !== key)
        : [...currentIds, key],
    )
  }

  return (
    <Modal
      size="lg"
      title={current.address}
      sub={current.type}
      onClose={onClose}
      footer={
        <>
          {writeLessons && current.kind === 'constant' && (
            <Button
              variant="secondary"
              loading={pending === 'update'}
              onClick={toggleActive}
            >
              {current.isActive ? 'إيقاف الفقرة' : 'تشغيل الفقرة'}
            </Button>
          )}
          {writeLessons && canDeleteLesson && (
            <Button
              variant="danger"
              loading={pending === 'remove'}
              onClick={() => setDialog({ type: 'delete-lesson' })}
            >
              حذف الفقرة
            </Button>
          )}
          {writeLessons && (
            <Button variant="secondary" onClick={() => onEdit?.(current)}>
              تعديل
            </Button>
          )}
          <Button variant="primary" onClick={onClose}>
            إغلاق
          </Button>
        </>
      }
    >
      <div className="lessons-stack">
        <div className="lessons-card__badges">
          <Badge kind={kind.badge}>{kind.label}</Badge>
          {!current.isActive && <Badge kind="red">متوقفة</Badge>}
          {current.kind === 'constant' && (
            <Badge kind="neutral">كل {weekdayName(current.weekday)}</Badge>
          )}
          {current.minutes ? (
            <Badge kind="neutral">{formatMinutes(current.minutes)}</Badge>
          ) : null}
        </div>

        <dl className="lessons-facts">
          {current.description && (
            <>
              <dt>الوصف</dt>
              <dd>{current.description}</dd>
            </>
          )}
          {current.reference && (
            <>
              <dt>المصدر</dt>
              <dd>{current.reference}</dd>
            </>
          )}
          <dt>الترتيب</dt>
          <dd dir="ltr">{current.sortOrder}</dd>
          {current.createdByName && (
            <>
              <dt>أضافها</dt>
              <dd>{current.createdByName}</dd>
            </>
          )}
        </dl>

        <div className="lessons-dist">
          <div className="lessons-dist__head">
            <strong>التوزيعات ({current.assignments.length})</strong>
            {writeLessons && current.kind !== 'constant' && (
              <Button
                variant="secondary"
                size="sm"
                icon="＋"
                onClick={() => setAddOpen((open) => !open)}
              >
                توزيع على فصول/تاريخ تاني
              </Button>
            )}
          </div>

          {addOpen && (
            <div className="lessons-addbox">
              <Field label="الفصول" required>
                <div className="lessons-chips">
                  {classes.map((cls) => {
                    const on = addClassIds.includes(String(cls.id))
                    return (
                      <button
                        key={cls.id}
                        type="button"
                        className={`lessons-chip${on ? ' is-on' : ''}`}
                        aria-pressed={on}
                        onClick={() => toggleAddClass(cls.id)}
                      >
                        {cls.name}
                      </button>
                    )
                  })}
                </div>
              </Field>
              <div className="lessons-form__row">
                <Field label="التاريخ" required>
                  <Input
                    type="date"
                    value={addDate}
                    onChange={(event) => setAddDate(event.target.value)}
                  />
                </Field>
                <Field label="المدة (دقايق)" hint="اختياري">
                  <Input
                    type="number"
                    min="1"
                    inputMode="numeric"
                    value={addMinutes}
                    onChange={(event) => setAddMinutes(event.target.value)}
                  />
                </Field>
              </div>
              <div className="lessons-form__actions">
                <Button variant="secondary" size="sm" onClick={() => setAddOpen(false)}>
                  إلغاء
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  loading={assignPending === 'add'}
                  onClick={submitAdd}
                >
                  ضيف التوزيع
                </Button>
              </div>
            </div>
          )}

          {current.assignments.length === 0 ? (
            <p className="muted small">
              {current.kind === 'constant'
                ? 'التوزيعات الثابتة بتتولد تلقائيًا في خطة كل فصل.'
                : 'الفقرة لسه مش متوزعة على فصول.'}
            </p>
          ) : (
            <Table
              stackOnMobile
              rows={current.assignments}
              rowKey={(row) => row.id}
              columns={[
                {
                  key: 'className',
                  label: 'الفصل',
                  mobile: 'الفصل',
                  render: (row) => row.className || classLabel(row.classId),
                },
                {
                  key: 'date',
                  label: 'التاريخ',
                  mobile: 'التاريخ',
                  render: (row) => <span dir="ltr">{formatDayShort(row.date)}</span>,
                },
                {
                  key: 'minutes',
                  label: 'المدة',
                  mobile: 'المدة',
                  align: 'center',
                  render: (row) => formatMinutes(row.minutes),
                },
                {
                  key: 'state',
                  label: 'الحالة',
                  mobile: 'الحالة',
                  sortable: false,
                  render: (row) =>
                    row.isSkipped ? (
                      <Badge kind="neutral">متخطاة</Badge>
                    ) : (
                      <Badge kind="green">ظاهرة</Badge>
                    ),
                },
                ...(writeLessons && current.kind !== 'constant'
                  ? [
                      {
                        key: 'actions',
                        label: '',
                        sortable: false,
                        render: (row) => (
                          <div className="lessons-rowactions">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                setDialog({ type: 'edit-assignment', assignment: row })
                              }
                            >
                              تعديل
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              className="btn-text-danger"
                              onClick={() =>
                                setDialog({ type: 'delete-assignment', assignment: row })
                              }
                            >
                              حذف
                            </Button>
                          </div>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          )}
        </div>
      </div>

      {dialog?.type === 'delete-lesson' && (
        <ConfirmDialog
          title="حذف الفقرة؟"
          message="الفقرة وتوزيعاتها هيتشالوا من المكتبة. الإجراء مش بيترجع."
          confirmLabel="احذف الفقرة"
          onClose={() => setDialog(null)}
          onConfirm={deleteLesson}
        />
      )}
      {dialog?.type === 'delete-assignment' && (
        <ConfirmDialog
          title="حذف التوزيع؟"
          message={`هيتشال توزيع الفقرة يوم ${formatDayShort(dialog.assignment.date)}.`}
          confirmLabel="احذف"
          onClose={() => setDialog(null)}
          onConfirm={() => deleteAssignment(dialog.assignment)}
        />
      )}
      {dialog?.type === 'force' && (
        <ConfirmDialog
          title="احذف مع الخدام؟"
          message="التوزيع عليه خدام. لو حذفته، مهامهم عليه هتتشال كمان."
          confirmLabel="احذف مع الخدام"
          onClose={() => setDialog(null)}
          onConfirm={() => deleteAssignment(dialog.assignment, true)}
        />
      )}
      {dialog?.type === 'edit-assignment' && (
        <EditAssignmentDialog
          assignId={dialog.assignment.id}
          date={dialog.assignment.date}
          minutes={dialog.assignment.minutes}
          onClose={() => setDialog(null)}
          onSaved={afterChange}
        />
      )}
    </Modal>
  )
}
