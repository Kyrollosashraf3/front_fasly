import { useEffect, useState } from 'react'
import { usePageTitle } from '../../context/TitleContext'
import { useToast } from '../../context/ToastContext'
import { useModal } from '../../context/ModalContext'
import { ChurchAPI, SaaPlanAPI, SeedAPI } from '../../lib/endpoints'
import { Button, IconButton } from '../../components/ui/Button'
import { Field, Input, Checkbox, Select } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { Icon } from '../../components/ui/Icon'
import { EmptyState, Loading, ErrorState } from '../../components/ui/States'
import './churches.css'

const EMPTY = {
  name: '',
  region: '',
  address: '',
  phone: '',
  phone_2: '',
  is_active: true,
  plan_id: '',
  plan_started_at: '',
  expiry_date: '',
}

const PERIOD_LABELS = { monthly: 'شهري', yearly: 'سنوي' }

function ChurchDialog({ church, plans, onSaved }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(church ? { ...church } : EMPTY)
  const [saving, setSaving] = useState(false)
  const set = (key) => (e) => setForm((v) => ({ ...v, [key]: e.target.value }))

  useEffect(() => {
    if (open) setForm(church ? { ...EMPTY, ...church } : { ...EMPTY })
  }, [open, church])

  const submit = async (e) => {
    e.preventDefault()
    if (!form.name.trim()) return
    setSaving(true)
    // Empty ids/dates must travel as null, never as an empty string - the API
    // reads a chosen package as an integer and a blank date as "compute it".
    const body = {
      ...form,
      plan_id: form.plan_id === '' || form.plan_id == null ? null : Number(form.plan_id),
      plan_started_at: form.plan_started_at || null,
      expiry_date: form.expiry_date || null,
    }
    try {
      if (church) await ChurchAPI.update(church.id, body)
      else await ChurchAPI.create(body)
      toast.success(church ? 'تم تعديل الكنيسة.' : 'تمت إضافة الكنيسة.')
      setOpen(false)
      onSaved()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      {church ? (
        <IconButton icon={<Icon name="edit" size={16} />} label="تعديل الكنيسة" onClick={() => setOpen(true)} />
      ) : (
        <Button variant="primary" icon={<Icon name="plus" size={16} />} onClick={() => setOpen(true)}>
          إضافة كنيسة
        </Button>
      )}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={church ? 'تعديل الكنيسة' : 'كنيسة جديدة'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>إلغاء</Button>
            <Button variant="primary" loading={saving} onClick={submit}>
              {church ? 'حفظ' : 'إضافة'}
            </Button>
          </>
        }
      >
        <form onSubmit={submit} className="stack">
          <Field label="اسم الكنيسة" required>
            <Input value={form.name} onChange={set('name')} placeholder="كنيسة الشهيد مارجرجس" />
          </Field>
          <div className="church-form-grid">
            <Field label="المنطقة"><Input value={form.region || ''} onChange={set('region')} /></Field>
            <Field label="العنوان"><Input value={form.address || ''} onChange={set('address')} /></Field>
            <Field label="التليفون"><Input value={form.phone || ''} onChange={set('phone')} /></Field>
            <Field label="تليفون إضافي"><Input value={form.phone_2 || ''} onChange={set('phone_2')} /></Field>
          </div>

          {/* The package is what turns features on for this church. */}
          <Field label="الباقة" hint="اختيارها بيحسب تاريخ الانتهاء تلقائيًا من مدة الباقة.">
            <Select
              value={form.plan_id ?? ''}
              onChange={set('plan_id')}
            >
              <option value="">بدون باقة</option>
              {plans.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.name} — {PERIOD_LABELS[plan.billing_period] || plan.billing_period} — {plan.price} جنيه
                </option>
              ))}
            </Select>
          </Field>
          <div className="church-form-grid">
            <Field label="تاريخ التفعيل" hint="افتراضيًا النهاردة">
              <Input type="date" dir="ltr" value={form.plan_started_at || ''} onChange={set('plan_started_at')} />
            </Field>
            <Field label="تاريخ الانتهاء" hint="اتركه فاضي للاحتساب التلقائي">
              <Input type="date" dir="ltr" value={form.expiry_date || ''} onChange={set('expiry_date')} />
            </Field>
          </div>

          <Checkbox
            label="الكنيسة نشطة"
            checked={Boolean(form.is_active)}
            onChange={(e) => setForm((v) => ({ ...v, is_active: e.target.checked }))}
          />
        </form>
      </Modal>
    </>
  )
}

export default function ChurchesPage() {
  usePageTitle('الكنائس')
  const toast = useToast()
  const modal = useModal()
  const [churches, setChurches] = useState([])
  const [plans, setPlans] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [seeding, setSeeding] = useState(false)

  const load = () => {
    setLoading(true)
    Promise.all([ChurchAPI.list(), SaaPlanAPI.list().catch(() => [])])
      .then(([churchRows, planRows]) => {
        setChurches(churchRows)
        setPlans(planRows || [])
      })
      .catch(setError)
      .finally(() => setLoading(false))
  }

  useEffect(load, [])

  const remove = async (church) => {
    const ok = await modal.confirm({
      title: `حذف "${church.name}"؟`,
      message: 'سيرفض الحذف إن كانت الكنيسة فيها بيانات.',
      confirmLabel: 'حذف',
    })
    if (!ok) return
    try {
      await ChurchAPI.remove(church.id)
      toast.success('تم حذف الكنيسة.')
      load()
    } catch (err) {
      toast.error(err.message)
    }
  }

  const seed = async () => {
    const ok = await modal.confirm({
      title: 'إنشاء بيانات تجريبية؟',
      message: 'هيخلق كنيستين أو يكمّل بياناتهما التجريبية بدون تكرار.',
      confirmLabel: 'إنشاء',
    })
    if (!ok) return
    setSeeding(true)
    try {
      const data = await SeedAPI.demo()
      toast.success(data.message || 'تم إنشاء بيانات التجربة.')
      load()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSeeding(false)
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <div className="page-head__sub">{loading ? ' ' : `${churches.length} كنيسة`}</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <Button variant="secondary" loading={seeding} icon={<Icon name="refresh" size={15} />} onClick={seed}>
            Seed بيانات التجربة
          </Button>
          <ChurchDialog plans={plans} onSaved={load} />
        </div>
      </div>

      {loading ? <Loading /> : error ? <ErrorState error={error} onRetry={load} /> : churches.length === 0 ? (
        <EmptyState icon="church" title="لا توجد كنائس" message="أضف الكنيسة الأولى." />
      ) : (
        <div className="church-grid">
          {churches.map((church) => (
            <article className="church-card" key={church.id}>
              <div className="church-card__icon"><Icon name="church" size={22} /></div>
              <div className="church-card__body">
                <div className="church-card__title">{church.name}</div>
                <div className="church-card__meta">{church.region || 'بدون منطقة'} · {church.address || 'بدون عنوان'}</div>
                <div className="church-card__plan">
                  <Icon name="star" size={13} />
                  {church.plan_name ? (
                    <span>
                      {church.plan_name}
                      {` · ${church.persons_count ?? 0}/${church.max_persons ?? 'بدون حد'} شخص`}
                      {church.expiry_date ? ` · ينتهي ${church.expiry_date}` : ''}
                    </span>
                  ) : (
                    <span>بدون باقة</span>
                  )}
                </div>
                <div className={church.is_active && !church.expired ? 'church-status church-status--active' : 'church-status'}>
                  {church.is_active ? (church.expired ? 'منتهية' : 'نشطة') : 'موقفة'}
                </div>
              </div>
              <div className="church-card__actions">
                <ChurchDialog church={church} plans={plans} onSaved={load} />
                <IconButton icon={<Icon name="trash" size={16} />} label="حذف الكنيسة" danger onClick={() => remove(church)} />
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  )
}
