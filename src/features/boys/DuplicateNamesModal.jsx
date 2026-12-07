import { useEffect, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useQuery } from '../../hooks'
import { Badge } from '../../components/ui/Badge'
import { Button, IconButton, LinkButton } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { Modal } from '../../components/ui/Modal'
import { Select } from '../../components/ui/Field'
import { Tabs } from '../../components/ui/Toolbar'
import { EmptyState, ErrorState, Loading } from '../../components/ui/States'
import { BoyAPI, FollowUpAPI, TeacherAPI } from '../../lib/endpoints'
import { formatDate, todayISO } from '../../lib/format'
import { FollowUpLogModal } from '../followup/FollowUpLogModal'

const THRESHOLDS = [70, 75, 80, 85, 90, 95]

/** The scopes that compare classes; "all" is worded per login (see below). */
const COMPARISON_SCOPES = [
  { value: 'same_class', label: 'نفس الفصل' },
  { value: 'diff_class', label: 'فصلين مختلفين' },
]

/** What the server matched on, in the words a user acts on. */
const WHY = {
  spelling: 'كتابة مختلفة للاسم',
  nested_name: 'اسم ناقص أو زيادة اسم',
}

function groupNote(group) {
  const phones = group.members.map((m) => m.phone).filter(Boolean)
  if (phones.length > 1 && new Set(phones).size < phones.length) return 'نفس رقم التليفون'
  return null
}

/**
 * DuplicateNamesModal — the boys whose names look alike, handled one card at
 * a time. Read-only for the directory itself: it points at the edit and delete
 * screens that already exist rather than changing a boy from here. The one
 * thing it writes is a follow-up log, which the sheet page keeps in its own
 * card.
 */
export function DuplicateNamesModal({
  open,
  onClose,
  classId,
  label,
  version,
  canManageBoys,
  canWrite,
  toast,
  openEdit,
  setViewing,
  remove,
}) {
  const { can, user, isBoy, myTeacherAssignmentId } = useAuth()
  const [threshold, setThreshold] = useState(80)
  const [scope, setScope] = useState('all')
  const [busyId, setBusyId] = useState(null)
  const [done, setDone] = useState([])
  const [logBoy, setLogBoy] = useState(null)
  const [logSaving, setLogSaving] = useState(false)
  // Servants of every class whose boys got a log card opened, fetched once.
  const [teachersByClass, setTeachersByClass] = useState({})

  const canLogFollowUp = !isBoy && can.writeFollowUp(user)
  // A manager chooses which servant a log is credited to; a servant is himself.
  const canPickMentor = can.writeDirectory(user)

  // The card is a sibling of this modal, so closing this one closes it too.
  useEffect(() => {
    if (!open) setLogBoy(null)
  }, [open])

  const teachersOf = (id) => teachersByClass[id] || []

  /** The servant a quick log is credited to: the boy's own, when he serves his class. */
  const mentorFor = (boy) => {
    if (!canPickMentor) return myTeacherAssignmentId ?? ''
    const list = teachersOf(boy.classId)
    return (
      list.find((t) => String(t.assignmentId) === String(boy.teacherAssignmentId))?.assignmentId ??
      list[0]?.assignmentId ??
      boy.teacherAssignmentId ??
      ''
    )
  }

  const openLog = (member) => {
    setLogBoy({
      ...member,
      assignmentId: member.id,
      fullName: member.fullName,
      classId: member.classId,
    })
    if (!canPickMentor || teachersByClass[member.classId]) return
    TeacherAPI.list({ class_id: member.classId })
      .then((list) => setTeachersByClass((byClass) => ({ ...byClass, [member.classId]: list })))
      .catch(() => setTeachersByClass((byClass) => ({ ...byClass, [member.classId]: [] })))
  }

  const saveLog = async (boy, values) => {
    const teacher = values.teacherAssignmentId || mentorFor(boy)
    if (!teacher) {
      toast.error(`حدد الخادم المسؤول عن ${boy.fullName}.`)
      return false
    }
    setLogSaving(true)
    try {
      await FollowUpAPI.create({
        teacherAssignmentId: Number(teacher),
        boyAssignmentId: boy.assignmentId ?? boy.id,
        status: values.status,
        date: values.action_date,
        note: values.note || null,
      })
      toast.success('تم تسجيل افتقاد جديد.')
      return true
    } catch (err) {
      toast.error(err.message)
      return false
    } finally {
      setLogSaving(false)
    }
  }

  // Inside one class there is no "another class" to compare against, so the
  // scope filter only appears when the whole directory is in view.
  const inOneClass = Boolean(classId)
  const effectiveScope = inOneClass ? 'all' : scope
  // The "all" tab is every class this login sees — the church's for the admeen
  // aam, his stage's for an amin marhala — which is exactly what `label` says.
  const scopeOptions = [{ value: 'all', label }, ...COMPARISON_SCOPES]

  const { data, loading, error, refetch } = useQuery(
    () =>
      BoyAPI.duplicateGroups({
        threshold,
        scope: effectiveScope,
        classId: classId || undefined,
      }),
    [open, threshold, effectiveScope, classId, version],
    { enabled: open },
  )

  const groups = (data?.groups || []).filter((g) => !done.includes(g.key))

  // The card rows carry the few fields needed to recognise a boy; the edit
  // screen needs his whole record.
  const withFullBoy = async (member, action) => {
    try {
      setBusyId(member.id)
      action(await BoyAPI.get(member.id))
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        size="lg"
        title="أسماء الأولاد المتكررة"
        sub={
          loading
            ? 'بيقارن كل الأسماء...'
            : data &&
            `${data.checked} اسم فى ${label} · ${groups.length} مجموعة محتاجة مراجعة`
        }
        headExtra={
          <div className="row" style={{ gap: 8 }}>
            <label className="xsmall muted" htmlFor="dup-threshold">
              نسبة التشابه
            </label>
            <Select
              id="dup-threshold"
              value={String(threshold)}
              onChange={(e) => setThreshold(Number(e.target.value))}
              style={{ width: 90 }}
            >
              {THRESHOLDS.map((t) => (
                <option key={t} value={t}>
                  {t}%
                </option>
              ))}
            </Select>
          </div>
        }
        footer={
          <div className="dup__foot">
            <span className="xsmall muted">
              دوس على اسم الولد يفتحلك ملفه تعدّي منه الحضور والافتقاد، وبعدين امسح المكرر.
              {done.length > 0 && ` تمت معالجة ${done.length}.`}
            </span>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              إغلاق
            </button>
          </div>
        }
      >
        {!inOneClass && (
          <Tabs value={scope} onChange={setScope} options={scopeOptions} />
        )}

        <div className="dup__body">
          {error ? (
            <ErrorState error={error} onRetry={refetch} />
          ) : loading ? (
            <Loading label="بيقارن الأسماء..." />
          ) : groups.length === 0 ? (
            <EmptyState
              icon="check"
              title="مفيش تكرار"
              message={
                done.length
                  ? 'كل اللي ظهر اتعالج.'
                  : `مفيش أسماء متشابهة فوق ${threshold}% ${inOneClass ? `في ${label}` : `بين ${label}`}.`
              }
            />
          ) : (
            groups.map((g) => {
              const note = groupNote(g)
              return (
                <article className="dup" key={g.key}>
                  <header className="dup__head">
                    <span className="dup__score">{g.score}%</span>
                    <div className="dup__why">
                      <div className="small bold">
                        {g.exact ? 'نفس الاسم بالظبط' : WHY[g.via] || 'أسماء متشابهة'}
                      </div>
                      <div className="xsmall muted">
                        {g.same_class ? 'في فصل واحد' : 'نفس الاسم في فصلين'}
                        {note && ` · ${note}`}
                      </div>
                    </div>
                    <Badge kind={g.exact ? 'red' : 'gold'}>
                      {g.members.length} سجلات
                    </Badge>
                    {canManageBoys && (
                      <LinkButton onClick={() => setDone((d) => [...d, g.key])}>
                        تمت المعالجة
                      </LinkButton>
                    )}
                  </header>

                  <ul className="dup__rows">
                    {g.members.map((m) => (
                      <li className="dup__row" key={m.assignmentId}>
                        <div className="dup__who">
                          <button
                            type="button"
                            className="dup__name"
                            title="فتح الملف — تعديل الحضور ومسح الافتقاد"
                            disabled={busyId === m.assignmentId}
                            onClick={() => withFullBoy(m, setViewing)}
                          >
                            {m.fullName}
                          </button>
                          <span className="xsmall muted">
                            {m.className || '—'} · {m.age !== null ? `${m.age} سنة` : 'السن مش مسجل'}
                          </span>
                        </div>
                        <div className="dup__meta">
                          {m.phone ? (
                            <a className="ltr" href={`tel:${m.phone}`}>
                              {m.phone}
                            </a>
                          ) : (
                            <span className="xsmall muted">من غير تليفون</span>
                          )}
                          <span className="xsmall muted">
                            {m.birthDate ? formatDate(m.birthDate, { withDay: false }) : '—'}
                          </span>
                          {m.teacherName && (
                            <span className="xsmall muted">{m.teacherName}</span>
                          )}
                        </div>
                        <div className="table__actions">
                          {canLogFollowUp && (
                            <Button
                              size="sm"
                              variant="primary"
                              icon={<Icon name="heart" size={14} />}
                              onClick={() => openLog(m)}
                            >
                              تسجيل افتقاد
                            </Button>
                          )}
                          <IconButton
                            icon={<Icon name="eye" size={16} />}
                            label="OO"
                            disabled={busyId === m.assignmentId}
                            onClick={() => withFullBoy(m, setViewing)}
                          />
                          {canManageBoys && (
                            <IconButton
                              icon={<Icon name="edit" size={16} />}
                              label="تعديل"
                              disabled={busyId === m.assignmentId}
                              onClick={() => withFullBoy(m, openEdit)}
                            />
                          )}
                          {canWrite && (
                            <IconButton
                              icon={<Icon name="trash" size={16} />}
                              label="حذف"
                              danger
                              disabled={busyId === m.assignmentId}
                              onClick={() =>
                                remove({ assignmentId: m.assignmentId, fullName: m.fullName })
                              }
                            />
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </article>
              )
            })
          )}
        </div>
      </Modal>

      <FollowUpLogModal
        open={Boolean(logBoy)}
        boy={logBoy}
        defaultDate={todayISO()}
        defaultTeacher={logBoy ? mentorFor(logBoy) : ''}
        teachers={logBoy ? teachersOf(logBoy.classId) : []}
        canPickMentor={canPickMentor}
        saving={logSaving}
        onSave={saveLog}
        onClose={() => setLogBoy(null)}
      />
    </>
  )
}
