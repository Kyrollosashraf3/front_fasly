import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useModal } from '../../context/ModalContext'
import { useToast } from '../../context/ToastContext'
import { Button } from '../../components/ui/Button'
import { Checkbox, Field, Input, Select } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { Icon } from '../../components/ui/Icon'
import { ClassAPI } from '../../lib/endpoints'
import { ApiError } from '../../lib/api'
import { copticYearLabel } from '../../lib/format'

const EMPTY = {
  name: '',
  academic_year: '',
  sort_order: '',
  next_class_id: '',
  is_terminal: false,
}

/**
 * ClassDialog — create (and, from the home grid, rename/delete) a class.
 * Managers only; the API is the final say.
 *
 *   <ClassDialog />                                  → "إضافة فصل"
 *   <ClassDialog class={cls} trigger="icon" />       → edit pencil
 */
export function ClassDialog({ class: klass, onSaved, trigger = 'button' }) {
  const { isSuperAdmin, allClasses: classes = [], refreshClasses } = useAuth()
  const toast = useToast()
  const modal = useModal()

  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(
    klass
      ? {
          name: klass.name,
          academic_year: klass.academic_year,
          sort_order: klass.sort_order ?? '',
          next_class_id: klass.next_class_id ?? '',
          is_terminal: Boolean(klass.is_terminal),
        }
      : EMPTY,
  )
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [yearOptions, setYearOptions] = useState([])

  // السنوات المتاحة في التطبيق + السنة الحالية الافتراضية (من السنوات).
  useEffect(() => {
    if (!open) return undefined
    let alive = true
    ClassAPI.years()
      .then((res) => {
        if (!alive) return
        const list = res?.years || []
        setYearOptions(list)
        const active = res?.current_year || list[0] || ''
        setForm((f) => (!klass && !f.academic_year ? { ...f, academic_year: active } : f))
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [open, klass])

  const yearChoices = useMemo(() => {
    const set = new Set(yearOptions)
    if (klass?.academic_year) set.add(klass.academic_year)
    if (form.academic_year) set.add(form.academic_year)
    return [...set].sort().reverse()
  }, [yearOptions, klass, form.academic_year])

  // الترقية على مرحلتين: السنة الجديدة الأول، وبعدها الفصل من فصول السنة دي.
  const [nextYear, setNextYear] = useState(() => {
    if (!klass?.next_class_id) return ''
    const target = (classes || []).find((c) => c.id === klass.next_class_id)
    return target?.academic_year || ''
  })

  const isEdit = Boolean(klass)
  const currentYear = form.academic_year.trim()
  // سنة الترقية لازم تكون غير سنة الفصل الحالية.
  const nextYears = [...new Set(
    (classes || [])
      .map((c) => c.academic_year)
      .filter((item) => item && item !== currentYear),
  )].sort()
  const nextOptions = (classes || []).filter(
    (c) => nextYear !== '' && c.academic_year === nextYear,
  )
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const validate = () => {
    const next = {}
    if (!form.name.trim()) next.name = 'اكتب اسم الفصل.'
    if (!form.academic_year.trim()) next.academic_year = 'اختار السنة الدراسية.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!validate()) return
    setBusy(true)
    const payload = {
      name: form.name.trim(),
      academic_year: form.academic_year.trim(),
      sort_order: form.sort_order === '' ? null : Number(form.sort_order),
      next_class_id:
        form.next_class_id === '' || nextYear === ''
          ? null
          : Number(form.next_class_id),
      is_terminal: Boolean(form.is_terminal),
    }
    try {
      if (isEdit) await ClassAPI.update(klass.id, payload)
      else await ClassAPI.create(payload)
      toast.success(isEdit ? 'تم تعديل الفصل.' : 'تمت إضافة الفصل.')
      setOpen(false)
      onSaved?.()
      refreshClasses()
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) toast.error(err.message)
      else setErrors({ name: err?.message })
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    const ok = await modal.confirm({
      title: `حذف "${klass.name}"؟`,
      message: 'لسه موجودين أولاد أو خدام في الفصل؟ السيرفر هيرفض الحذف.',
      confirmLabel: 'حذف',
    })
    if (!ok) return
    try {
      await ClassAPI.remove(klass.id)
      toast.success('تم حذف الفصل.')
      onSaved?.()
      refreshClasses()
    } catch (err) {
      toast.error(err.message)
    }
  }

  const triggerBtn =
    trigger === 'icon' ? (
      <Button variant="ghost" size="sm" icon={<Icon name="edit" size={15} />} onClick={() => setOpen(true)}>
        تعديل
      </Button>
    ) : (
      <Button variant="primary" icon={<Icon name="plus" size={16} />} onClick={() => setOpen(true)}>
        إضافة فصل
      </Button>
    )

  return (
    <>
      {triggerBtn}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={isEdit ? 'تعديل الفصل' : 'إضافة فصل جديد'}
        sub={isEdit ? klass.name : 'الفصل = مجموعة أولاد وخدام لسنة دراسية واحدة'}
        footer={
          <>
            {isEdit && isSuperAdmin && (
              <Button variant="danger" onClick={remove} style={{ marginInlineEnd: 'auto' }}>
                <Icon name="trash" size={15} />
                حذف
              </Button>
            )}
            <Button variant="secondary" onClick={() => setOpen(false)}>
              إلغاء
            </Button>
            <Button variant="primary" loading={busy} onClick={submit}>
              {isEdit ? 'حفظ' : 'إضافة'}
            </Button>
          </>
        }
      >
        <form className="stack" onSubmit={submit} noValidate>
          <Field label="اسم الفصل" required htmlFor="cls-name" error={errors.name}>
            <Input
              id="cls-name"
              placeholder="مثال: أولي ابتدائي"
              value={form.name}
              error={errors.name}
              onChange={set('name')}
              autoFocus
            />
          </Field>

          <Field label="العام الدراسي" required htmlFor="cls-year" error={errors.academic_year}>
            <Select
              id="cls-year"
              value={form.academic_year}
              error={errors.academic_year}
              onChange={set('academic_year')}
              searchable
            >
              <option value="">— اختار السنة —</option>
              {yearChoices.map((item) => (
                <option key={item} value={item}>
                  {copticYearLabel(item)}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="رقم الفصل في الكنيسة"
            hint="الرقم الأصغر يظهر ويترقّى الأول"
            htmlFor="cls-order"
          >
            <Input
              id="cls-order"
              type="number"
              dir="ltr"
              placeholder="1"
              value={form.sort_order}
              onChange={set('sort_order')}
            />
          </Field>

          <Field label="سنة الترقية" htmlFor="cls-next-year">
            <Select
              id="cls-next-year"
              value={nextYear}
              onChange={(event) => {
                const value = event.target.value
                setNextYear(value)
                // الفصل المختار من سنة تانية مبقاش صالح.
                setForm((f) => ({ ...f, next_class_id: '' }))
              }}
              searchable
            >
              <option value="">— بدون (يفضل مكانه) —</option>
              {nextYears.map((item) => (
                <option key={item} value={item}>
                  {copticYearLabel(item)}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="الفصل التالي (الترقية)"
            hint={
              nextYear === ''
                ? 'اختار سنة الترقية الأول عشان تظهر فصولها.'
                : 'سيبها فاضية أو اختار الفصل نفسه لو الولد بيفضل مكانه (مثال: شباب).'
            }
            htmlFor="cls-next"
          >
            <Select
              id="cls-next"
              value={form.next_class_id}
              onChange={set('next_class_id')}
              disabled={nextYear === ''}
              searchable
            >
              <option value="">— بدون (يفضل مكانه) —</option>
              {nextOptions
                .filter((c) => c.id !== klass?.id || form.is_terminal)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}{' '}
                    {c.academic_year &&
                    !String(c.name || '').includes(copticYearLabel(c.academic_year))
                      ? `(${copticYearLabel(c.academic_year)})`
                      : ''}
                  </option>
                ))}
            </Select>
          </Field>

          <Checkbox
            label="آخر محطة (شباب / خريج) — الترقية تحتاج قرار يدوي"
            checked={form.is_terminal}
            onChange={(e) => setForm((f) => ({ ...f, is_terminal: e.target.checked }))}
          />

          <button type="submit" className="sr-only" tabIndex={-1} aria-hidden="true" />
        </form>
      </Modal>
    </>
  )
}
