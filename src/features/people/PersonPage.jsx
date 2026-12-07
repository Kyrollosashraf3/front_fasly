import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Button, IconButton } from '../../components/ui/Button'
import { Field, Input, Select, Textarea } from '../../components/ui/Field'
import { Icon } from '../../components/ui/Icon'
import { Table } from '../../components/ui/Table'
import { ErrorState, Loading } from '../../components/ui/States'
import { useAuth } from '../../context/AuthContext'
import { useModal } from '../../context/ModalContext'
import { usePageTitle } from '../../context/TitleContext'
import { useToast } from '../../context/ToastContext'
import { useQuery } from '../../hooks'
import { AssignmentAPI, ClassAPI, PersonAPI } from '../../lib/endpoints'
import { ROLES, ROLE_BADGE_KIND, ROLE_LABELS } from '../../lib/roles'
import { AssignmentDialog } from './AssignmentDialog'
import './people.css'

const EMPTY = {
  fullName: '',
  phone: '',
  phone2: '',
  gender: '',
  birthDate: '',
  zone: '',
  address: '',
  note: '',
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
  const { can, user, currentRole } = useAuth()
  const isNew = !personId || personId === 'new'
  const manager = can.writeDirectory(user)
  const backLabel =
    currentRole === ROLES.SUPER_ADMIN || currentRole === ROLES.ABONA
      ? 'الشعب'
      : 'ولادي'

  const [form, setForm] = useState(EMPTY)
  const [busy, setBusy] = useState(false)
  const [dialog, setDialog] = useState(null)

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
  const classes = useQuery(() => ClassAPI.list(), [])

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
      note: person.data.note || '',
    })
  }, [person.data])

  const classNames = useMemo(() => {
    const map = new Map()
    for (const row of classes.data || []) map.set(row.id, row.name)
    return map
  }, [classes.data])

  const roles = useMemo(
    () => new Set((assignments.data || []).map((row) => row.roleName)),
    [assignments.data],
  )
  const isBoy = roles.has('user')
  const isServant = roles.has('teacher')

  const set = (key) => (event) =>
    setForm((current) => ({ ...current, [key]: event.target.value }))

  const reloadAssignments = () => assignments.refetch()

  const save = async (event) => {
    event.preventDefault()
    if (!form.fullName.trim()) {
      toast.error('اكتب اسم الشخص.')
      return
    }
    setBusy(true)
    try {
      if (isNew) {
        const saved = await PersonAPI.create(form)
        toast.success('تمت إضافة الشخص — أضف تعيينه دلوقتي.')
        navigate(`/people/${saved.personId}`, { replace: true })
      } else {
        await PersonAPI.update(personId, form)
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
              ? 'البيانات الشخصية مرة واحدة — والتعيين بعد كده'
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
        <form className="people__form" onSubmit={save}>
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
          <Field label="ملاحظات" htmlFor="person-note">
            <Textarea id="person-note" value={form.note} onChange={set('note')} rows={2} />
          </Field>
          <div className="people__form-actions">
            <Button variant="primary" type="submit" loading={busy}>
              {isNew ? 'إضافة الشخص' : 'حفظ البيانات'}
            </Button>
          </div>
        </form>
      </section>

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
