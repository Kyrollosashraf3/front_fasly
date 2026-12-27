import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useModal } from '../../context/ModalContext'
import { useToast } from '../../context/ToastContext'
import { useUnsavedGuard } from '../../context/UnsavedChangesContext'
import { useChurch } from '../../context/ChurchContext'
import { useQuery } from '../../hooks'
import { Button } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { Modal } from '../../components/ui/Modal'
import { BoyAPI, ClassAPI, TeacherAPI } from '../../lib/endpoints'
import { ApiError } from '../../lib/api'
import { calcAge } from '../../lib/format'
import {
  EMPTY,
  boyAssignmentPayload,
  boyPersonPayload,
  formStateFor,
  joinName,
  validateBoy,
} from './boyFormModel'
import { BoyFormFields } from './BoyFormFields'
import { PersonPhotoPicker } from '../images/PersonPhotoPicker'

export { FlagDot, NoteCell } from './boyBits'

/** The server's two answers to a name that is already on file. */
const CLASH_CODES = ['person_name_taken', 'person_name_similar']

const clashOf = (err) => {
  const detail = err instanceof ApiError ? err.detail : null
  return detail && CLASH_CODES.includes(detail.code) ? detail : null
}

const WHY = {
  same_name: 'نفس الاسم',
  nested_name: 'اسم ناقص أو زيادة اسم',
  phone: 'نفس التليفون',
  national_id: 'نفس الرقم القومي',
}

/**
 * NameClashNote — the directory already has this person, or one close to him.
 * A full match offers linking a new assignment to the existing person instead
 * of creating a duplicate human row.
 */
function NameClashNote({ clash, busy, onConfirm, onGoTo }) {
  const taken = clash.code === 'person_name_taken'
  const first = clash.matches?.[0]
  return (
    <div className={`clash ${taken ? 'clash--taken' : 'clash--similar'}`} role="alert">
      <div className="clash__head">
        <Icon name="alert" size={16} />
        <span className="bold">
          {taken ? 'الشخص ده مسجّل عندنا بالفعل' : 'مسجّل عندنا اسم بيشبهه'}
        </span>
      </div>

      <ul className="clash__list">
        {(clash.matches || []).map((match) => (
          <li key={match.personId} className="clash__row">
            <button
              type="button"
              className="clash__name"
              title="انتقل لكارت بياناته"
              onClick={() => onGoTo(match)}
            >
              {match.fullName}
            </button>
            <span className="xsmall muted">
              {match.phone || '—'}
              {match.score < 100 && ` · ${match.score}%`}
              {WHY[match.via] && ` · ${WHY[match.via]}`}
            </span>
          </li>
        ))}
      </ul>

      <div className="clash__foot">
        <span className="xsmall muted">
          {taken
            ? 'هيتم ربط الدور الجديد بنفس الشخص بدل ما يتسجل مرتين.'
            : 'لو هو نفس الشخص اربط بيه، ولو شخص تاني كمّل تسجيله.'}
        </span>
        <div className="row" style={{ gap: 8 }}>
          {first?.assignmentId && (
            <Button variant="secondary" onClick={() => onGoTo(first)}>
              انتقل للموجود
            </Button>
          )}
          <Button variant="primary" loading={busy} onClick={onConfirm}>
            {taken ? 'اربط بنفس الشخص' : 'تأكيد التسجيل'}
          </Button>
        </div>
      </div>
    </div>
  )
}

/**
 * BoyForm — create / edit one boy.
 *   <BoyForm open onClose={fn} boy={row|null} defaultClassId={n} onSaved={fn} />
 */
export function BoyForm({ open, onClose, boy, defaultClassId, onSaved }) {
  const { classes, isServant: servantLogin, activeAssignment, can, user, currentYear } = useAuth()
  const { churches, selectedChurchId, isSuperAdmin } = useChurch()
  const toast = useToast()
  const modal = useModal()

  // Re-filing a boy under another servant is the amin's job. A servant login
  // gets no field, so the assignment on file cannot be moved by accident while
  // he fixes a phone number.
  const canWrite = can.writeDirectory(user)
  const assignsServant = !servantLogin

  // الفصل مش محصور في فصل الخادم: `classes` جاية من الـscope (فصل واحد لو خادم)،
  // ودي بتقرا كتالوج الكنيسة كله عشان يضيف الولد في أي فصل.
  const { data: allClasses } = useQuery(() => ClassAPI.list(), [open])
  const classChoices = useMemo(() => {
    const list = allClasses?.length ? allClasses : classes
    const inYear = currentYear
      ? list.filter((c) => String(c.academic_year || '').trim() === String(currentYear))
      : list
    return inYear.length ? inYear : classes
  }, [allClasses, classes, currentYear])

  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  // A person the directory already knows, waiting for the person to answer.
  const [clash, setClash] = useState(null)
  // The pristine form, so we can tell an edited form from a visited one.
  const [initial, setInitial] = useState('')

  useEffect(() => {
    if (!open) return
    setErrors({})
    setClash(null)
    const next = formStateFor(boy, defaultClassId, classChoices)
    if (!boy && isSuperAdmin) {
      next.churchId = String(
        selectedChurchId ??
                        classChoices.find((item) => String(item.id) === next.classId)?.church_id ??
          '',
      )
    }
    // A new boy a servant is adding is his own, without him choosing.
    if (!boy && servantLogin && activeAssignment?.id) {
      next.teacherAssignmentId = String(activeAssignment.id)
    }
    setInitial(JSON.stringify(next))
    setForm(next)
  }, [
    open,
    boy,
    defaultClassId,
    classChoices,
    servantLogin,
    activeAssignment,
    isSuperAdmin,
    selectedChurchId,
  ])

  const isEdit = Boolean(boy)
  const dirty = open && JSON.stringify(form) !== initial
  const set = (key) => (e) =>
    setForm((f) => ({ ...f, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))
  const setChurch = (e) => {
    const churchId = e.target.value
    setForm((current) => ({
      ...current,
      churchId,
      classId: '',
      teacherAssignmentId: '',
    }))
  }

  /** One of the three name boxes; a new name is a new question. */
  const setNamePart = (index) => (e) => {
    setClash(null)
    setForm((f) => {
      const parts = [...f.name_parts]
      parts[index] = e.target.value
      return { ...f, name_parts: parts }
    })
  }

  // Servants of the class being picked - a boy may only be filed under one
  // of them, so the list has to follow the class select.
  const { data: servants, loading: servantsLoading } = useQuery(
    () => (form.classId ? TeacherAPI.list({ class_id: form.classId }) : Promise.resolve([])),
    [open, form.classId],
    { enabled: open && assignsServant },
  )

  useEffect(() => {
    if (!assignsServant) return
    // Only trust a list that has actually arrived for this class.
    if (!open || servantsLoading || !servants?.length) return
    if (
      form.teacherAssignmentId &&
      !servants.some((t) => String(t.assignmentId) === String(form.teacherAssignmentId))
    ) {
      setForm((f) => ({ ...f, teacherAssignmentId: '' }))
    }
  }, [open, servants, servantsLoading, form.teacherAssignmentId, assignsServant])

  const performSave = async ({ confirmSimilar = false, linkPersonId = null } = {}) => {
    const nextErrors = validateBoy(form, isEdit)
    if (!isEdit && isSuperAdmin && !form.churchId) nextErrors.churchId = 'اختر الكنيسة.'
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return false

    // Search before create: an existing phone / national id / name means this
    // is the same human taking another role, not a second person row.
    let personId = linkPersonId
    if (!isEdit && !personId && !confirmSimilar) {
      setBusy(true)
      try {
        const found = await BoyAPI.duplicates({
          full_name: joinName(form.name_parts),
          phone: form.phone,
          national_id: form.nationalId,
        })
        if (found) {
          setClash(found)
          setBusy(false)
          return false
        }
      } catch {
        /* duplicate scan is a convenience; a failure must not block the save */
      } finally {
        setBusy(false)
      }
    }

    setBusy(true)
    try {
      const person = boyPersonPayload(form)
      // خادم بيضيف ولد في فصل تاني: مفيش ربط بخادم، لأن مجموعته في فصله.
      const sameClass =
        String(form.classId) === String(activeAssignment?.classId ?? '')
      const assignment = boyAssignmentPayload(form, {
        assignTeacher: assignsServant || (!isEdit && sameClass),
      })
      if (isEdit) {
        // A servant edits personal data only. Class/servant assignment is
        // managed by the class amin and above.
        if (canWrite) {
          await BoyAPI.update(boy.assignmentId, {
            person,
            classId: assignment.classId,
            teacherAssignmentId: assignsServant ? assignment.teacherAssignmentId : undefined,
            currentTeacherAssignmentId: boy.teacherAssignmentId,
          })
        } else {
          await BoyAPI.updatePerson(boy.personId, person)
        }
      } else {
        await BoyAPI.create({
          person,
          personId,
          classId: assignment.classId,
          teacherAssignmentId: assignment.teacherAssignmentId,
          churchId: isSuperAdmin ? Number(form.churchId) : undefined,
        })
      }
      setClash(null)
      toast.success(isEdit ? 'تم تعديل بيانات الولد.' : 'تمت إضافة الولد.')
      setInitial(JSON.stringify(form))
      onClose()
      onSaved?.()
      return true
    } catch (err) {
      const found = clashOf(err)
      if (found) setClash(found)
      else if (err instanceof ApiError && err.fields && Object.keys(err.fields).length)
        setErrors(err.fields)
      else toast.error(err.message)
      return false
    } finally {
      setBusy(false)
    }
  }

  /**
   * Leave the form for the person already on file. Only a person who already
   * has a boy assignment can be opened directly; otherwise the same clash card
   * simply links the new assignment to him.
   */
  const goToBoy = async (match) => {
    if (!match?.assignmentId) return
    if (dirty) {
      const ok = await modal.confirm({
        title: 'انتقال لكارت الولد الموجود؟',
        message: 'هتقفل الإضافة من غير حفظ، واللي كتبته هيتلغى.',
        confirmLabel: 'انتقل',
        kind: 'danger',
      })
      if (!ok) return
    }
    onClose()
    setTimeout(() => {
      window.location.hash = `#/class/${match.classId}/boys?boy=${match.assignmentId}`
    }, 60)
  }

  const submit = (e) => {
    e.preventDefault()
    // A confirmed exact duplicate links the existing person; a merely similar
    // name is still a new person unless the user presses «اربط».
    const personId =
      clash?.code === 'person_name_taken' ? (clash?.matches?.[0]?.personId ?? null) : null
    performSave({ confirmSimilar: Boolean(clash), linkPersonId: personId })
  }

  /** Close, asking first when the form carries unsaved edits. */
  const requestClose = async () => {
    if (!dirty) {
      onClose()
      return
    }
    const ok = await modal.confirm({
      title: 'تجاهل التعديلات؟',
      message: 'لو قفلت دلوقتي هتخسر أي تعديلات لسه متحفظتش.',
      confirmLabel: 'تجاهل وخروج',
      kind: 'danger',
    })
    if (ok) onClose()
  }

  // Block navigation / refresh while the form has unsaved edits.
  useUnsavedGuard(open && dirty, perSave(() => performSave()), 'فيه تعديلات على بيانات الولد لسه متحفظتش.')

  const age = calcAge(form.birthDate)
  const selectableChurches = selectedChurchId
    ? churches.filter((church) => church.id === selectedChurchId)
    : churches

  return (
    <Modal
      open={open}
      onClose={requestClose}
      size="lg"
      title={isEdit ? 'تعديل بيانات الولد' : 'إضافة ولد جديد'}
      sub={isEdit ? boy.fullName : 'البيانات الأساسية للولد'}
      footer={
        <>
          <Button variant="secondary" onClick={requestClose}>
            إلغاء
          </Button>
          <Button variant="primary" loading={busy} onClick={submit}>
            {isEdit ? 'حفظ التعديلات' : 'إضافة'}
          </Button>
        </>
      }
    >
      <BoyFormFields
        form={form}
        set={set}
        setForm={setForm}
        setNamePart={setNamePart}
        errors={errors}
        classes={classChoices}
        churches={selectableChurches}
        showChurch={!isEdit && isSuperAdmin}
        onChurchChange={setChurch}
        servants={servants}
        showServant={assignsServant}
        age={age}
        isEdit={isEdit}
        photoPicker={
          isEdit && boy?.personId ? (
            <PersonPhotoPicker
              personId={boy.personId}
              url={boy.latestImageUrl}
              name={boy.fullName}
              onChanged={onSaved}
            />
          ) : null
        }
        nameNote={
          clash && (
            <NameClashNote
              clash={clash}
              busy={busy}
              onConfirm={() =>
                performSave({
                  confirmSimilar: true,
                  linkPersonId:
                    clash.code === 'person_name_taken'
                      ? (clash.matches?.[0]?.personId ?? null)
                      : null,
                })
              }
              onGoTo={goToBoy}
            />
          )
        }
        onSubmit={submit}
      />
    </Modal>
  )
}

/** Small wrapper: the guard wants a function, not the promise it returns. */
function perSave(fn) {
  return () => {
    fn()
  }
}
