import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Button, IconButton } from '../../components/ui/Button'
import { Checkbox, ChipSelect, Field, Input, Select } from '../../components/ui/Field'
import { Icon } from '../../components/ui/Icon'
import { Table } from '../../components/ui/Table'
import { ErrorState, Loading } from '../../components/ui/States'
import { useAuth } from '../../context/AuthContext'
import { useChurch } from '../../context/ChurchContext'
import { useModal } from '../../context/ModalContext'
import { usePageTitle } from '../../context/TitleContext'
import { useToast } from '../../context/ToastContext'
import { useQuery } from '../../hooks'
import { AssignmentAPI, ClassAPI, PersonAPI } from '../../lib/endpoints'
import { ROLE_IDS } from '../../lib/adapters'
import { FATHERS, SKILLS } from '../../lib/constants'
import { getCurrentPosition, mapsUrl } from '../../lib/geo'
import { ROLES, ROLE_BADGE_KIND, ROLE_LABELS } from '../../lib/roles'
import { ImagesSection } from '../images/ImagesSection'
import { AssignmentDialog } from './AssignmentDialog'
import { PersonHistory } from './PersonHistory'
import { ASSIGNABLE_ROLES, roleNeedsClass } from './constants'
import './people.css'

const EMPTY = {
  fullName: '',
  phone: '',
  phone2: '',
  gender: '',
  birthDate: '',
  zone: '',
  address: '',
  fatherName: '',
  nationalId: '',
  skills: [],
  custom: '',
  lat: '',
  lng: '',
  note: '',
  issueFlag: false,
}

/**
 * PersonPage — the human, once.
 *
 * His personal data lives at the top and is written one time; everything that
 * changes with the service year is an assignment underneath (role + class +
 * active). «تعيين كخادم» is the same form with the role already fixed, so a
 * boy who starts serving never retypes a single field.
 */
export default function PersonPage() {
  const { personId } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const modal = useModal()
  const { can, user, currentRole, isSuperAdmin, classes: currentClasses = [] } = useAuth()
  const { selectedChurchId } = useChurch()
  const isNew = !personId || personId === 'new'
  const manager = can.writeDirectory(user)
  const backLabel =
    currentRole === ROLES.SUPER_ADMIN || currentRole === ROLES.ABONA
      ? 'الشعب'
      : 'ولادي'

  const [form, setForm] = useState(EMPTY)
  const [busy, setBusy] = useState(false)
  const [dialog, setDialog] = useState(null)
  const [locating, setLocating] = useState(false)
  const [noteOpen, setNoteOpen] = useState(false)
  const noteRef = useRef(null)
  // A new person is written together with his assignments, in one save:
  // the rows below are staged first and posted right after the person.
  const [draftAssignments, setDraftAssignments] = useState([])
  const [draftRole, setDraftRole] = useState(ROLES.USER)
  const [draftClassId, setDraftClassId] = useState('')
  const [assignError, setAssignError] = useState('')

  const person = useQuery(
    () => (isNew ? null : PersonAPI.get(personId)),
    [personId],
  )
  const assignments = useQuery(
    () =>
      isNew
        ? []
        : AssignmentAPI.list().then((rows) =>
            rows.filter((row) => String(row.personId) === String(personId)),
          ),
    [personId],
  )
  const classesQuery = useQuery(() => ClassAPI.list(), [])

  usePageTitle(isNew ? 'إضافة شخص' : person.data?.fullName || 'شخص')

  useEffect(() => {
    if (!person.data) return
    setForm({
      fullName: person.data.fullName || '',
      phone: person.data.phone || '',
      phone2: person.data.phone2 || '',
      gender: person.data.gender || '',
      birthDate: person.data.birthDate || '',
      zone: person.data.zone || '',
      address: person.data.address || '',
      fatherName: person.data.fatherName || '',
      nationalId: person.data.nationalId || '',
      skills: (person.data.skills || []).filter((s) => SKILLS.includes(s)),
      custom: (person.data.skills || [])
        .filter((s) => !SKILLS.includes(s))
        .join('، '),
      lat: person.data.lat ?? '',
      lng: person.data.lng ?? '',
      note: person.data.note || '',
      issueFlag: Boolean(person.data.issueFlag),
    })
  }, [person.data])

  // Moving between «إضافة شخص» and an existing file must not carry a draft over.
  useEffect(() => {
    setDraftAssignments([])
    setDraftRole(ROLES.USER)
    setDraftClassId('')
    setAssignError('')
  }, [personId])

  // One class only? Preselect it so the assignment is one click away.
  useEffect(() => {
    if (!isNew || draftClassId) return
    if (currentClasses.length === 1) setDraftClassId(String(currentClasses[0].id))
  }, [isNew, draftClassId, currentClasses])

  const classNames = useMemo(() => {
    const map = new Map()
    for (const row of classesQuery.data || []) map.set(row.id, row.name)
    return map
  }, [classesQuery.data])

  const roles = useMemo(
    () => new Set((assignments.data || []).map((row) => row.roleName)),
    [assignments.data],
  )
  const isBoy = roles.has('user')
  const isServant = roles.has('teacher')

  // The amin hands out every role; a servant enrolling someone may only file
  // him as a boy inside a class he answers for (the backend enforces the same).
  const roleOptions = manager
    ? ASSIGNABLE_ROLES
    : ASSIGNABLE_ROLES.filter((option) => option.value === ROLES.USER)

  const set = (key) => (event) =>
    setForm((current) => ({ ...current, [key]: event.target.value }))

  const hasLocation = form.lat !== '' && form.lat != null && form.lng !== '' && form.lng != null

  // ملاحظة بتكبر مع الكتابة.
  useEffect(() => {
    if (!noteRef.current) return
    noteRef.current.style.height = 'auto'
    noteRef.current.style.height = `${noteRef.current.scrollHeight}px`
  }, [form.note, noteOpen])

  const captureLocation = async () => {
    setLocating(true)
    try {
      const { latitude, longitude } = await getCurrentPosition()
      setForm((current) => ({
        ...current,
        lat: String(latitude),
        lng: String(longitude),
      }))
      toast.success('تم تسجيل اللوكيشن.')
    } catch (err) {
      toast.error(err.message || 'فشل تحديد الموقع.')
    } finally {
      setLocating(false)
    }
  }

  // The typed «أخرى» skill lives inside the same `skills` array; coordinates
  // are numbers or nothing, so a blank box clears them.
  const personPayload = () => {
    const custom = form.custom
      .split('،')
      .map((s) => s.trim())
      .filter(Boolean)
    const skills = [...new Set([...form.skills, ...custom])]
    return {
      ...form,
      skills,
      lat: form.lat === '' || form.lat == null ? null : Number(form.lat),
      lng: form.lng === '' || form.lng == null ? null : Number(form.lng),
      issueFlag: Boolean(form.issueFlag),
    }
  }

  const reloadAssignments = () => assignments.refetch()

  const addDraftAssignment = () => {
    const needsClass = roleNeedsClass(draftRole)
    if (needsClass && !draftClassId) {
      setAssignError('اختار الفصل الأول.')
      return
    }
    const classId = needsClass ? Number(draftClassId) : null
    const duplicate = draftAssignments.some(
      (row) => row.role === draftRole && String(row.classId) === String(classId),
    )
    if (duplicate) {
      setAssignError('التعيين ده مضاف بالفعل.')
      return
    }
    setDraftAssignments((rows) => [...rows, { role: draftRole, classId }])
    setAssignError('')
  }

  const removeDraftAssignment = (index) =>
    setDraftAssignments((rows) => rows.filter((_, i) => i !== index))

  const save = async (event) => {
    event.preventDefault()
    if (!form.fullName.trim()) {
      toast.error('اكتب اسم الشخص.')
      return
    }
    // A person with no assignment cannot appear in «الشعب», so a new person
    // is saved with at least one — exactly what the form is asking for.
    if (isNew && !draftAssignments.length) {
      setAssignError('ضيّف تعيين واحد على الأقل (دور + فصل) قبل الحفظ.')
      return
    }
    setBusy(true)
    try {
      if (isNew) {
        // Super admin without a picked church gets asked by the global church
        // guard; once picked, the request header carries it.
        const churchId = isSuperAdmin ? selectedChurchId ?? undefined : undefined
        const saved = await PersonAPI.create({ ...personPayload(), churchId })
        const failed = []
        for (const item of draftAssignments) {
          try {
            await AssignmentAPI.create({
              personId: saved.personId,
              roleId: ROLE_IDS[item.role],
              classId: item.classId,
            })
          } catch (err) {
            failed.push(
              `${ROLE_LABELS[item.role] || item.role} — ${
                classNames.get(item.classId) || `فصل ${item.classId}`
              }: ${err.message}`,
            )
          }
        }
        if (failed.length) {
          toast.error(`اتحفظ الشخص، بس التعيين ما اتحفظش: ${failed[0]}`)
        } else {
          toast.success('تمت إضافة الشخص وتعيينه.')
        }
        navigate(`/people/${saved.personId}`, { replace: true })
      } else {
        await PersonAPI.update(personId, personPayload())
        toast.success('تم حفظ البيانات الشخصية.')
        person.refetch()
      }
    } catch (err) {
      toast.error(err)
    } finally {
      setBusy(false)
    }
  }

  const toggleAssignment = async (assignment) => {
    try {
      await AssignmentAPI.update(assignment.assignmentId, {
        isActive: !assignment.isActive,
      })
      toast.success(assignment.isActive ? 'تم إيقاف التعيين.' : 'تم تنشيط التعيين.')
      reloadAssignments()
    } catch (err) {
      toast.error(err)
    }
  }

  const removeAssignment = async (assignment) => {
    const confirmed = await modal.confirm({
      title: 'حذف التعيين؟',
      message: `${ROLE_LABELS[assignment.roleName]} — ${
        classNames.get(assignment.classId) || 'بدون فصل'
      }. الشخص نفسه مش هيتحذف.`,
      confirmLabel: 'حذف التعيين',
    })
    if (!confirmed) return
    try {
      await AssignmentAPI.remove(assignment.assignmentId)
      toast.success('تم حذف التعيين.')
      reloadAssignments()
    } catch (err) {
      toast.error(err)
    }
  }

  const columns = [
    {
      key: 'role',
      label: 'الدور',
      render: (assignment) => (
        <Badge kind={ROLE_BADGE_KIND[assignment.roleName] || 'neutral'}>
          {ROLE_LABELS[assignment.roleName] || assignment.roleName}
        </Badge>
      ),
    },
    {
      key: 'class',
      label: 'الفصل',
      render: (assignment) =>
        classNames.get(assignment.classId) || <span className="muted">بدون فصل</span>,
    },
    {
      key: 'state',
      label: 'الحالة',
      render: (assignment) => (
        <Badge kind={assignment.isActive ? 'green' : 'neutral'}>
          {assignment.isActive ? 'نشط' : 'متوقف'}
        </Badge>
      ),
    },
    ...(manager
      ? [
          {
            key: 'actions',
            label: '',
            sortable: false,
            align: 'end',
            render: (assignment) => (
              <span className="people__row-actions">
                <IconButton
                  icon={<Icon name={assignment.isActive ? 'close' : 'check'} size={15} />}
                  label={assignment.isActive ? 'إيقاف التعيين' : 'تنشيط التعيين'}
                  onClick={() => toggleAssignment(assignment)}
                />
                <IconButton
                  icon={<Icon name="trash" size={15} />}
                  label="حذف التعيين"
                  onClick={() => removeAssignment(assignment)}
                />
              </span>
            ),
          },
        ]
      : []),
  ]

  if (!isNew && person.loading && !person.data) {
    return <Loading label="جارٍ تحميل بيانات الشخص..." />
  }
  if (!isNew && person.error) {
    return <ErrorState error={person.error} onRetry={person.refetch} />
  }

  return (
    <>
      <div className="page-head">
        <div>
          <Button
            variant="ghost"
            size="sm"
            className="mytrip__back"
            onClick={() => navigate('/people')}
          >
            <Icon name="chevronStart" size={15} /> {backLabel}
          </Button>
          <div className="page-head__sub">
            {isNew
              ? 'اكتب البيانات، حدّد تعيينه، وبعدين احفظ في الآخر'
              : 'البيانات الشخصية مشتركة بين كل تعييناته'}
          </div>
        </div>
        {!isNew && manager && (
          <div className="people__head-actions">
            {isBoy && !isServant && (
              <Button
                variant="secondary"
                icon={<Icon name="servant" size={16} />}
                onClick={() =>
                  setDialog({
                    people: [{ ...person.data, personId: Number(personId) }],
                    lockRole: 'teacher',
                    title: 'تعيين كخادم',
                  })
                }
              >
                تعيين كخادم
              </Button>
            )}
            <Button
              variant="primary"
              icon={<Icon name="plus" size={16} />}
              onClick={() =>
                setDialog({
                  people: [{ ...person.data, personId: Number(personId) }],
                })
              }
            >
              تعيين جديد
            </Button>
          </div>
        )}
      </div>

      <section className="people__card">
        <h2 className="people__card-title">البيانات الشخصية</h2>
        <form id="person-form" className="people__form" onSubmit={save}>
          <Field label="الاسم" required htmlFor="person-name">
            <Input id="person-name" value={form.fullName} onChange={set('fullName')} />
          </Field>
          <Field label="التليفون" htmlFor="person-phone">
            <Input id="person-phone" dir="ltr" value={form.phone} onChange={set('phone')} />
          </Field>
          <Field label="هاتف بديل" htmlFor="person-phone2">
            <Input id="person-phone2" dir="ltr" value={form.phone2} onChange={set('phone2')} />
          </Field>
          <Field label="تاريخ الميلاد" htmlFor="person-birth">
            <Input
              id="person-birth"
              type="date"
              value={form.birthDate ? String(form.birthDate).slice(0, 10) : ''}
              onChange={set('birthDate')}
            />
          </Field>
          <Field label="النوع" htmlFor="person-gender">
            <Select id="person-gender" value={form.gender} onChange={set('gender')}>
              <option value="">—</option>
              <option value="m">ذكر</option>
              <option value="f">أنثى</option>
            </Select>
          </Field>
          <Field label="المنطقة" htmlFor="person-zone">
            <Input id="person-zone" value={form.zone} onChange={set('zone')} />
          </Field>
          <Field label="العنوان" htmlFor="person-address">
            <Input id="person-address" value={form.address} onChange={set('address')} />
          </Field>
          <Field label="أب الاعتراف" htmlFor="person-father">
            <Select
              id="person-father"
              value={form.fatherName}
              onChange={set('fatherName')}
              searchable
              searchPlaceholder="ابحث باسم أبونا..."
            >
              <option value="">— بدون —</option>
              {FATHERS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="الرقم القومي" htmlFor="person-national">
            <Input
              id="person-national"
              dir="ltr"
              inputMode="numeric"
              maxLength={20}
              placeholder="14 رقم"
              value={form.nationalId}
              onChange={set('nationalId')}
            />
          </Field>
          <Field label="المهارات" htmlFor="person-skills">
            <ChipSelect
              options={SKILLS}
              value={form.skills}
              ariaLabel="مهارات الشخص"
              onChange={(v) => setForm((f) => ({ ...f, skills: v }))}
            />
          </Field>
          {(form.skills.includes('أخرى') || form.custom.trim()) && (
            <Field
              label="اكتب المهارة"
              htmlFor="person-skill-custom"
              hint="بتتخزن في نفس عمود المهارات"
            >
              <Input
                id="person-skill-custom"
                placeholder="مثال: خياطة"
                value={form.custom}
                onChange={set('custom')}
              />
            </Field>
          )}
          <Field
            label="اللوكيشن"
            htmlFor="person-location"
            hint="سجّل مكان الولد الحالي وكمّل البيانات، وبعدين احفظ"
          >
            <div className="people__location">
              <Button
                type="button"
                variant="secondary"
                loading={locating}
                onClick={captureLocation}
                icon={<Icon name="pin" size={15} />}
              >
                {hasLocation ? 'تحديث اللوكيشن' : 'تسجيل اللوكيشن الحالي'}
              </Button>
              {hasLocation && (
                <a
                  className="people__location-link"
                  href={mapsUrl(form.lat, form.lng)}
                  target="_blank"
                  rel="noreferrer"
                >
                  تم تسجيل الموقع ✓ — اعرضه على الخريطة
                </a>
              )}
            </div>
          </Field>
          <div className="field">
            {form.note || noteOpen ? (
              <>
                <label className="field__label" htmlFor="person-note">
                  ملاحظات
                </label>
                <textarea
                  ref={noteRef}
                  id="person-note"
                  className="textarea people__note"
                  rows={1}
                  autoFocus={noteOpen && !form.note}
                  value={form.note}
                  onChange={set('note')}
                />
              </>
            ) : (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                icon={<Icon name="plus" size={14} />}
                onClick={() => setNoteOpen(true)}
              >
                ملحوظة
              </Button>
            )}
          </div>
          <div className="field">
            <Checkbox
              label="محتاج متابعة (يظهر بعلامة حمرا في القوائم)"
              checked={form.issueFlag}
              onChange={(e) =>
                setForm((f) => ({ ...f, issueFlag: e.target.checked }))
              }
            />
          </div>
          {!isNew && (
            <div className="people__form-actions">
              <Button variant="primary" type="submit" loading={busy}>
                حفظ البيانات
              </Button>
            </div>
          )}
        </form>
      </section>

      {!isNew && (
        <section className="people__card">
          <div className="people__card-head">
            <h2 className="people__card-title">الصور</h2>
            <span className="muted small">
              ارفع صورة أو أكثر للشخص مع ملاحظة
            </span>
          </div>
          <ImagesSection
            kind="person"
            targetId={Number(personId)}
            accept="image/*"
            canUpload
            canDelete={manager || can.managePhotos(user)}
            addLabel="رفع صور"
            emptyText="لسه مفيش صور."
          />
        </section>
      )}

      {isNew && (
        <section className="people__card">
          <div className="people__card-head">
            <h2 className="people__card-title">التعيين</h2>
            <span className="muted small">
              الدور والفصل بيتحفظوا مع الشخص في نفس الخطوة
            </span>
          </div>

          <div className="people__form">
            <Field label="الدور" required htmlFor="person-assign-role">
              <Select
                id="person-assign-role"
                value={draftRole}
                onChange={(event) => setDraftRole(event.target.value)}
              >
                {roleOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>

            <Field
              label="الفصل"
              required={roleNeedsClass(draftRole)}
              htmlFor="person-assign-class"
              hint={
                roleNeedsClass(draftRole)
                  ? undefined
                  : 'الدور ده على مستوى الكنيسة كلها — سيب الفصل فاضي.'
              }
            >
              <Select
                id="person-assign-class"
                value={draftClassId}
                onChange={(event) => setDraftClassId(event.target.value)}
                searchable
                searchPlaceholder="ابحث باسم الفصل..."
              >
                <option value="">
                  {roleNeedsClass(draftRole) ? '— اختر الفصل —' : '— بدون فصل —'}
                </option>
                {currentClasses.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
              </Select>
            </Field>

            <div className="people__form-actions">
              <Button
                variant="secondary"
                icon={<Icon name="plus" size={16} />}
                onClick={addDraftAssignment}
              >
                تأكيد
              </Button>
            </div>
          </div>

          {assignError && (
            <p className="people__error" role="alert">
              {assignError}
            </p>
          )}

          {draftAssignments.length > 0 && (
            <div className="people__drafts">
              {draftAssignments.map((row, index) => (
                <span key={`${row.role}-${row.classId}`} className="people__draft">
                  <Badge kind={ROLE_BADGE_KIND[row.role] || 'neutral'}>
                    {ROLE_LABELS[row.role] || row.role}
                  </Badge>
                  <span>
                    {row.classId != null
                      ? classNames.get(row.classId) || `فصل ${row.classId}`
                      : 'كل الكنيسة'}
                  </span>
                  <IconButton
                    icon={<Icon name="trash" size={14} />}
                    label="حذف التعيين"
                    onClick={() => removeDraftAssignment(index)}
                  />
                </span>
              ))}
            </div>
          )}

          <div className="people__form-actions" style={{ marginTop: 'var(--sp-4)' }}>
            <Button variant="primary" type="submit" form="person-form" loading={busy}>
              إضافة الشخص
            </Button>
          </div>
        </section>
      )}

      {!isNew && (
        <section className="people__card">
          <div className="people__card-head">
            <h2 className="people__card-title">التعيينات</h2>
            <span className="muted small">
              الدور والفصل — الشخص نفسه مابتتكررش
            </span>
          </div>
          {assignments.loading && !assignments.data ? (
            <Loading label="جارٍ تحميل التعيينات..." />
          ) : (assignments.data || []).length === 0 ? (
            <p className="people__hint">
              لسه مفيش تعيين. اضغط «تعيين جديد» واختار الدور والفصل.
            </p>
          ) : (
            <Table
              columns={columns}
              rows={assignments.data}
              rowKey={(row) => row.assignmentId}
              compact
            />
          )}
        </section>
      )}

      {!isNew && <PersonHistory personId={personId} />}

      {dialog && (
        <AssignmentDialog
          people={dialog.people}
          lockRole={dialog.lockRole || null}
          title={dialog.title}
          onClose={() => setDialog(null)}
          onSaved={reloadAssignments}
        />
      )}
    </>
  )
}
