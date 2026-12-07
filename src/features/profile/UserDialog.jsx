import { useEffect, useMemo, useState } from 'react'
import { useToast } from '../../context/ToastContext'
import { AuthAPI } from '../../lib/endpoints'
import { ROLES, ROLE_OPTIONS, SUPER_ONLY_ROLES } from '../../lib/roles'
import { isPhone, normalisePhone } from '../../lib/constants'
import { Button } from '../../components/ui/Button'
import { Field, Input, Select } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { EMPTY_USER, OWNER_ROLES, attachedBoy, attachedTeacher, handleOf } from './accountHelpers'
import { ClassGroupPicker } from './ClassGroupPicker'

/** Create / edit one login: phone, optional password, role, owner and class group. */
export function UserDialog({ target, teachers, boys, canSuper, classes, classLabel, onClose, onSaved }) {
  const toast = useToast()
  const isEdit = typeof target === 'object' && target !== null
  const [form, setForm] = useState(EMPTY_USER)
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState({})

  useEffect(() => {
    if (!target) return
    setErrors({})
    const t = attachedTeacher(teachers, target)
    const b = attachedBoy(boys, target)
    setForm(
      isEdit
        ? {
            phone: target.phone || '',
            password: '',
            role: target.role,
            teacherAssignmentId: t ? String(t.assignmentId) : '',
            boyAssignmentId: b ? String(b.assignmentId) : '',
            class_ids: target.managed_class_ids || [],
          }
        : { ...EMPTY_USER, class_ids: [] },
    )
  }, [target, isEdit, teachers, boys])

  const roleOptions = useMemo(
    () => ROLE_OPTIONS.filter((r) => !SUPER_ONLY_ROLES.includes(r.value) || canSuper),
    [canSuper],
  )

  const role = form.role
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const capturedOwner = useMemo(() => {
    if (!isEdit) return ''
    const t = attachedTeacher(teachers, target)
    if (t) return `${t.fullName} — ${classLabel(t.classId)}`
    const b = attachedBoy(boys, target)
    if (b) return `${b.fullName} — ${classLabel(b.classId)}`
    return ''
  }, [isEdit, target, teachers, boys, classLabel])

  // Editing keeps the owner the manager clicked on: it is shown read-only so he
  // never has to pick the servant again. Switching the role re-opens the picker.
  const lockOwner = isEdit && target.role === role && Boolean(capturedOwner)

  const ownerOptions = () => {
    if (OWNER_ROLES.includes(role) || role === ROLES.GENERAL_ADMIN) {
      return [
        <option key="none" value="">
          — اختر الخادم —
        </option>,
        ...teachers.map((t) => (
          <option key={t.assignmentId} value={t.assignmentId}>
            {t.fullName} ({classLabel(t.classId)})
          </option>
        )),
      ]
    }
    if (role === 'user') {
      return [
        <option key="none" value="">
          — اختر الولد —
        </option>,
        ...boys.map((b) => (
          <option key={b.assignmentId} value={b.assignmentId}>
            {b.fullName} ({classLabel(b.classId)})
          </option>
        )),
      ]
    }
    return [
      <option key="none" value="">
        بدون (أدمن عام)
      </option>,
    ]
  }

  /** A stage amin *is* a servant: his classes are rows of that servant row. */
  const isStageAmin = role === ROLES.GENERAL_ADMIN

  const submit = async (e) => {
    e.preventDefault()
    const next = {}
    const phone = normalisePhone(form.phone)

    // A new account is addressed by phone; the owner sets his own password
    // later from the signup screen, so the password field stays optional.
    if (!isEdit && !phone) next.phone = 'رقم التليفون مطلوب.'
    else if (phone && !isPhone(phone)) next.phone = 'رقم التليفون غير صحيح (01xxxxxxxxx).'
    if (form.password && form.password.length < 8)
      next.password = 'كلمة المرور 8 حروف على الأقل.'
    if ((OWNER_ROLES.includes(role) || isStageAmin) && !form.teacherAssignmentId)
      next.owner = 'اختر الخادم.'
    if (role === 'user' && !form.boyAssignmentId) next.owner = 'اختر الولد.'
    if (isStageAmin && !form.class_ids.length) next.classes = 'اختار فصل واحد على الأقل.'
    setErrors(next)
    if (Object.keys(next).length) return

    const payload = { role }
    payload.phone = phone || null
    if (form.password) payload.password = form.password

    // The account is linked to the shared person row; the legacy owner keys
    // carry the *assignment* id the picker shows, which is how the current
    // contract validates a role. Both travel together — the unused one is
    // explicitly null.
    const chosen = OWNER_ROLES.includes(role) || isStageAmin ? form.teacherAssignmentId : form.boyAssignmentId
    const chosenRow = [...teachers, ...boys].find(
      (row) => String(row.assignmentId) === String(chosen),
    )
    payload.person_id = chosenRow?.personId ?? target?.person_id ?? null

    if (OWNER_ROLES.includes(role)) {
      payload.teacher_id = Number(form.teacherAssignmentId)
      payload.boy_id = null
    } else if (role === 'user') {
      payload.boy_id = Number(form.boyAssignmentId)
      payload.teacher_id = null
    } else if (isStageAmin) {
      // The servant assignment carries both his name and his group: the classes
      // he answers for are rows of it, so the link is what makes the role work.
      payload.teacher_id = Number(form.teacherAssignmentId)
      payload.boy_id = null
      payload.class_ids = form.class_ids
    } else {
      payload.teacher_id = null
      payload.boy_id = null
    }

    setBusy(true)
    try {
      if (isEdit) {
        await AuthAPI.updateUser(target.id, payload)
        // The group is its own table, so it travels separately — and only the
        // church-wide amin may write it.
        if (isStageAmin && canSuper) await AuthAPI.setUserClasses(target.id, form.class_ids)
        toast.success('تم تعديل الحساب.')
      } else {
        await AuthAPI.createUser(payload)
        toast.success('تم إنشاء الحساب.')
      }
      onSaved?.()
    } catch (err) {
      setErrors({ phone: err.message })
    } finally {
      setBusy(false)
    }
  }

  if (!target) return null

  return (
    <Modal
      open
      onClose={onClose}
      title={isEdit ? 'تعديل حساب' : 'إضافة حساب'}
      sub={isEdit ? handleOf(target) : 'رقم التليفون + الصلاحية والمسند إليه'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button variant="primary" loading={busy} onClick={submit}>
            {isEdit ? 'حفظ التعديلات' : 'إضافة'}
          </Button>
        </>
      }
    >
      <form className="stack" onSubmit={submit} noValidate>
        <Field
          label="رقم التليفون"
          required={!isEdit}
          htmlFor="u-phone"
          error={errors.phone}
          hint="به يسجّل الدخول ويكمل التسجيل"
        >
          <Input
            id="u-phone"
            type="tel"
            dir="ltr"
            inputMode="tel"
            autoComplete="tel"
            placeholder="01012345678"
            value={form.phone}
            error={errors.phone}
            onChange={set('phone')}
          />
        </Field>

        <Field
          label="كلمة المرور"
          htmlFor="u-pass"
          error={errors.password}
          hint={isEdit ? 'اتركه فارغًا عشان تسيبها زي ما هي.' : 'اتركه فارغًا لو هيكمل التسجيل بنفسه.'}
        >
          <Input
            id="u-pass"
            type="password"
            minLength={8}
            autoComplete="new-password"
            value={form.password}
            error={errors.password}
            onChange={set('password')}
          />
        </Field>

        <Field label="الصلاحية" htmlFor="u-role">
          <Select id="u-role" value={form.role} onChange={set('role')}>
            {roleOptions.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </Select>
        </Field>

        {isStageAmin ? (
          <>
            {lockOwner ? (
              <Field label="الخادم" hint="متحدد تلقائيًا من الحساب.">
                <Input value={capturedOwner} readOnly disabled />
              </Field>
            ) : (
              <Field
                label="الخادم"
                required
                htmlFor="u-owner"
                error={errors.owner}
                hint="لازم خادم مسجل في الدليل — الفصول اللي هو مسئول عنها بتتحفظ على صفه هو."
              >
                <Select
                  id="u-owner"
                  value={form.teacherAssignmentId}
                  error={errors.owner}
                  onChange={set('teacherAssignmentId')}
                  searchable
                  searchPlaceholder="ابحث باسم الخادم..."
                >
                  {ownerOptions()}
                </Select>
              </Field>
            )}

            <Field
              label="الفصول اللي هو مسئول عنها"
              required
              error={errors.classes}
              hint="اختار الفصل الواحد، أو المرحلة كلها من عنوانها."
            >
              {canSuper ? (
                <ClassGroupPicker
                  classes={classes}
                  selected={form.class_ids}
                  onChange={(class_ids) => setForm((f) => ({ ...f, class_ids }))}
                />
              ) : (
                <p className="small muted">
                  أمين المرحلة بيخصص فصوله الأدمن العام —{' '}
                  {form.class_ids.map(classLabel).join('، ') || 'بدون فصول'}.
                </p>
              )}
            </Field>
          </>
        ) : OWNER_ROLES.includes(role) || role === 'user' ? (
          lockOwner ? (
            <Field label={role === 'user' ? 'الولد' : 'الخادم'} hint="متحدد تلقائيًا من الحساب.">
              <Input value={capturedOwner} readOnly disabled />
            </Field>
          ) : (
            <Field
              label={role === 'user' ? 'الولد' : 'الخادم'}
              required
              htmlFor="u-owner"
              error={errors.owner}
            >
              <Select
                id="u-owner"
                value={role === 'user' ? form.boyAssignmentId : form.teacherAssignmentId}
                error={errors.owner}
                onChange={set(role === 'user' ? 'boyAssignmentId' : 'teacherAssignmentId')}
                searchable
                searchPlaceholder={role === 'user' ? 'ابحث باسم الولد...' : 'ابحث باسم الخادم...'}
              >
                {ownerOptions()}
              </Select>
            </Field>
          )
        ) : lockOwner ? (
          <Field label="الخادم" hint="متحدد تلقائيًا من الحساب.">
            <Input value={capturedOwner} readOnly disabled />
          </Field>
        ) : (
          <p className="small muted">الأدمن العام مسند لكل الفصول تلقائيًا.</p>
        )}

        <button type="submit" className="sr-only" tabIndex={-1} aria-hidden="true" />
      </form>
    </Modal>
  )
}
