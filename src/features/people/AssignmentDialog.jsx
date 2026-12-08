import { useEffect, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Field, Select } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../context/ToastContext'
import { ROLE_IDS } from '../../lib/adapters'
import { AssignmentAPI, ClassAPI } from '../../lib/endpoints'
import { ASSIGNABLE_ROLES, roleNeedsClass } from './constants'

/**
 * AssignmentDialog — «الدور والفصل بس».
 *
 * The person already exists (or was just created); this only adds the
 * assignment. `lockRole` is how «تعيين كخادم» asks for the class alone, and
 * `people` holds more than one person for a bulk assignment.
 */
export function AssignmentDialog({
  people,
  lockRole = null,
  title,
  onClose,
  onSaved,
}) {
  const toast = useToast()
  const [role, setRole] = useState(lockRole || 'user')
  const [classId, setClassId] = useState('')
  const [classes, setClasses] = useState([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    ClassAPI.list()
      .then((rows) => {
        if (alive) setClasses(Array.isArray(rows) ? rows : [])
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  const targets = people || []
  const needsClass = roleNeedsClass(role)

  const submit = async () => {
    if ((needsClass && !classId) || !targets.length) return
    setBusy(true)
    let saved = 0
    const failed = []
    for (const person of targets) {
      try {
        await AssignmentAPI.create({
          personId: person.personId,
          roleId: ROLE_IDS[role],
          classId: needsClass ? Number(classId) : null,
        })
        saved += 1
      } catch (err) {
        failed.push(`${person.fullName}: ${err.message}`)
      }
    }
    setBusy(false)
    if (saved) toast.success(`تم إضافة ${saved} تعيين.`)
    if (failed.length) toast.error(failed[0])
    onSaved?.()
    onClose()
  }

  return (
    <Modal
      open
      title={title || (lockRole ? 'تعيين' : 'تعيين جديد')}
      sub={
        targets.length === 1
          ? targets[0].fullName
          : `${targets.length} شخص — نفس الدور والفصل لكلهم`
      }
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={needsClass && !classId}
            onClick={submit}
          >
            تعيين
          </Button>
        </>
      }
    >
      <div className="stack">
        {!lockRole && (
          <Field label="الدور" required htmlFor="assign-role">
            <Select
              id="assign-role"
              value={role}
              onChange={(e) => setRole(e.target.value)}
            >
              {ASSIGNABLE_ROLES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field
          label="الفصل"
          required={needsClass}
          htmlFor="assign-class"
          hint={
            needsClass
              ? 'نفس الشخص يقدر يكون ولد في فصل وخادم في فصل تاني.'
              : 'الدور ده على مستوى الكنيسة كلها — سيب الفصل فاضي.'
          }
        >
          <Select
            id="assign-class"
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
            searchable
            searchPlaceholder="ابحث باسم الفصل..."
          >
            <option value="">{needsClass ? '— اختر الفصل —' : '— بدون فصل —'}</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <p className="people__hint">
          التعيين بيضيف دور جديد لنفس الشخص — بياناته مابتتكتبش تاني.
        </p>
      </div>
    </Modal>
  )
}
