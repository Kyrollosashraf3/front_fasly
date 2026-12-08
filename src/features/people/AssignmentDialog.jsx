import { useEffect, useMemo, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Field, Select } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { ROLE_IDS } from '../../lib/adapters'
import { AssignmentAPI, AuthAPI, ClassAPI } from '../../lib/endpoints'
import { ROLES } from '../../lib/roles'
import {
  assignableRolesFor,
  roleIsMultiClass,
  roleNeedsClass,
} from './constants'

/**
 * AssignmentDialog — «الدور والفصل بس».
 *
 * The person already exists (or was just created); this only adds the
 * assignment. `lockRole` is how «تعيين كخادم» asks for the class alone, and
 * `people` holds more than one person for a bulk assignment.
 *
 * Two role rules live here:
 *   - «أمين مرحلة» takes several classes at once: one assignment per class.
 *   - «أبونا» is offered to the platform owner only, and is created for the
 *     person behind an existing أبونا account in the same church.
 */
export function AssignmentDialog({
  people,
  lockRole = null,
  title,
  onClose,
  onSaved,
}) {
  const toast = useToast()
  const { currentRole, user } = useAuth()
  const isSuperAdmin = currentRole === ROLES.SUPER_ADMIN

  const [role, setRole] = useState(lockRole || 'user')
  const [classId, setClassId] = useState('')
  const [classIds, setClassIds] = useState([])
  const [classes, setClasses] = useState([])
  const [accounts, setAccounts] = useState([])
  const [abonaAccountId, setAbonaAccountId] = useState('')
  const [busy, setBusy] = useState(false)

  const targets = people || []
  const roleOptions = useMemo(() => assignableRolesFor(isSuperAdmin), [isSuperAdmin])
  const needsClass = roleNeedsClass(role)
  const multiClass = roleIsMultiClass(role)
  const isAbona = role === 'abona'
  const churchId = targets[0]?.churchId ?? user?.church_id ?? null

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

  // حسابات أبونا في نفس الكنيسة: التعيين بيتم لصاحب الحساب المختار.
  useEffect(() => {
    if (!isAbona) return
    let alive = true
    AuthAPI.users()
      .then((rows) => {
        if (!alive) return
        const list = (Array.isArray(rows) ? rows : []).filter(
          (row) =>
            row.role === 'abona' &&
            (churchId == null || Number(row.church_id) === Number(churchId)),
        )
        setAccounts(list)
        if (list.length === 1) setAbonaAccountId(String(list[0].id))
      })
      .catch(() => {
        if (alive) setAccounts([])
      })
    return () => {
      alive = false
    }
  }, [isAbona, churchId])

  const abonaPerson = useMemo(() => {
    const account = accounts.find((row) => String(row.id) === String(abonaAccountId))
    if (!account) return null
    return {
      personId: account.person_id,
      fullName: account.display_name || account.phone,
    }
  }, [accounts, abonaAccountId])

  const toggleClass = (id) => {
    const key = String(id)
    setClassIds((current) =>
      current.includes(key) ? current.filter((row) => row !== key) : [...current, key],
    )
  }

  const submit = async () => {
    if (!targets.length) return
    if (isAbona && !abonaPerson) {
      return toast.error('اختار حساب أبونا الموجود في نفس الكنيسة.')
    }
    const classList = isAbona
      ? [null]
      : needsClass
        ? multiClass
          ? classIds
          : classId
            ? [classId]
            : []
        : [null]
    if (needsClass && classList.length === 0) {
      return toast.error(multiClass ? 'اختار فصل واحد على الأقل.' : 'اختار الفصل.')
    }
    const who = isAbona ? [abonaPerson] : targets

    setBusy(true)
    let saved = 0
    const failed = []
    for (const person of who) {
      for (const chosen of classList) {
        try {
          await AssignmentAPI.create({
            personId: person.personId,
            roleId: ROLE_IDS[role],
            classId: chosen ? Number(chosen) : null,
          })
          saved += 1
        } catch (err) {
          failed.push(`${person.fullName}: ${err.message}`)
        }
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
          : `${targets.length} شخص — نفس الدور${
              multiClass ? ' والفصول' : ' والفصل'
            } لكلهم`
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
            disabled={needsClass && (multiClass ? classIds.length === 0 : !classId)}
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
              {roleOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
        )}

        {isAbona ? (
          <>
            <Field
              label="حساب أبونا"
              required
              htmlFor="assign-abona"
              hint="الأب الكاهن لازم يكون له حساب في نفس الكنيسة؛ التعيين بيتعمل لصاحب الحساب المختار."
            >
              <Select
                id="assign-abona"
                value={abonaAccountId}
                onChange={(e) => setAbonaAccountId(e.target.value)}
                searchable
                searchPlaceholder="ابحث بالاسم أو التليفون..."
              >
                <option value="">— اختر حساب أبونا —</option>
                {accounts.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.display_name || row.phone} · {row.phone}
                  </option>
                ))}
              </Select>
            </Field>
            {accounts.length === 0 && (
              <p className="people__hint">
                مفيش حساب أبونا في الكنيسة دي. اعمل حساب بدور «أبونا» الأول من
                شاشة المستخدمين.
              </p>
            )}
          </>
        ) : multiClass ? (
          <Field
            label="الفصول"
            required
            hint="اختار أكتر من فصل — بيتعمل تعيين لكل فصل بضغطة واحدة."
          >
            <div className="people__classlist">
              {classes.map((row) => {
                const on = classIds.includes(String(row.id))
                return (
                  <label
                    key={row.id}
                    className={`people__classpick${on ? ' is-on' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => toggleClass(row.id)}
                    />
                    {row.name}
                  </label>
                )
              })}
            </div>
          </Field>
        ) : (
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
        )}

        <p className="people__hint">
          التعيين بيضيف دور جديد لنفس الشخص — بياناته مابتتكتبش تاني.
        </p>
      </div>
    </Modal>
  )
}
