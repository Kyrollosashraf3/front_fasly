import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useChurch } from '../../context/ChurchContext'
import { usePageTitle } from '../../context/TitleContext'
import { useToast } from '../../context/ToastContext'
import { useModal } from '../../context/ModalContext'
import { SaaPlanAPI, SaaSApi } from '../../lib/endpoints'
import { ROLES } from '../../lib/roles'
import { Button, IconButton } from '../../components/ui/Button'
import { Checkbox, Field, Input, Select } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { Icon } from '../../components/ui/Icon'
import { EmptyState, ErrorState, Loading } from '../../components/ui/States'
import './billing.css'

const STATUS_LABELS = {
  active: 'نشط',
  expiring: 'قرب ينتهي',
  expired: 'منتهي',
  suspended: 'موقوف',
  none: 'بدون باقة',
}

const PERIOD_LABELS = { monthly: 'شهري', yearly: 'سنوي' }

const EMPTY_PLAN = {
  name: '',
  billing_period: 'monthly',
  price: '',
  max_persons: '',
  features: [],
  description: '',
  is_active: true,
}

const today = () => new Date().toISOString().slice(0, 10)

/** Feature toggle chips, keyed by the catalogue key and labelled in Arabic. */
function FeaturePicker({ features, value, onChange }) {
  return (
    <div className="chips">
      {features.map((feature) => {
        const on = value.includes(feature.key)
        return (
          <button
            type="button"
            key={feature.key}
            className={`chip${on ? ' chip--on' : ''}`}
            aria-pressed={on}
            onClick={() =>
              onChange(
                on ? value.filter((key) => key !== feature.key) : [...value, feature.key],
              )
            }
          >
            {feature.label}
          </button>
        )
      })}
    </div>
  )
}

/** Create/edit one package. Monthly and yearly are two rows, so two ids. */
function PlanDialog({ plan, features, onSaved }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(EMPTY_PLAN)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setForm(
      plan
        ? {
            name: plan.name,
            billing_period: plan.billing_period,
            price: String(plan.price ?? ''),
            max_persons: plan.max_persons == null ? '' : String(plan.max_persons),
            features: plan.features || [],
            description: plan.description || '',
            is_active: plan.is_active,
          }
        : { ...EMPTY_PLAN },
    )
  }, [open, plan])

  const set = (key) => (event) =>
    setForm((value) => ({ ...value, [key]: event.target.value }))

  const submit = async (event) => {
    event.preventDefault()
    if (!form.name.trim()) return
    setSaving(true)
    const body = {
      name: form.name.trim(),
      billing_period: form.billing_period,
      price: Number(form.price) || 0,
      max_persons: form.max_persons === '' ? null : Number(form.max_persons),
      features: form.features,
      description: form.description || null,
      is_active: form.is_active,
    }
    try {
      if (plan) await SaaPlanAPI.update(plan.id, body)
      else await SaaPlanAPI.create(body)
      toast.success(plan ? 'تم تعديل الباقة.' : 'تم إنشاء الباقة.')
      setOpen(false)
      onSaved()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      {plan ? (
        <IconButton
          icon={<Icon name="edit" size={16} />}
          label="تعديل الباقة"
          onClick={() => setOpen(true)}
        />
      ) : (
        <Button
          variant="primary"
          icon={<Icon name="plus" size={16} />}
          onClick={() => setOpen(true)}
        >
          باقة جديدة
        </Button>
      )}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={plan ? `تعديل باقة «${plan.name}»` : 'باقة جديدة'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              إلغاء
            </Button>
            <Button variant="primary" loading={saving} onClick={submit}>
              {plan ? 'حفظ' : 'إنشاء'}
            </Button>
          </>
        }
      >
        <form className="stack" onSubmit={submit}>
          <div className="billing-form-grid">
            <Field label="اسم الباقة" required>
              <Input value={form.name} onChange={set('name')} placeholder="الباقة الأساسية" />
            </Field>
            <Field label="نوع الاشتراك" required>
              <Select value={form.billing_period} onChange={set('billing_period')}>
                <option value="monthly">شهري</option>
                <option value="yearly">سنوي</option>
              </Select>
            </Field>
            <Field label="قيمة الاشتراك (جنيه)" required>
              <Input
                type="number"
                min="0"
                step="0.01"
                dir="ltr"
                value={form.price}
                onChange={set('price')}
              />
            </Field>
            <Field label="أقصى عدد للأشخاص" hint="اتركه فاضي = بدون حد">
              <Input
                type="number"
                min="0"
                dir="ltr"
                value={form.max_persons}
                onChange={set('max_persons')}
              />
            </Field>
          </div>
          <Field label="الفيتشرز الظاهرة في الباقة">
            <FeaturePicker
              features={features}
              value={form.features}
              onChange={(next) => setForm((value) => ({ ...value, features: next }))}
            />
          </Field>
          <Field label="وصف مختصر">
            <Input value={form.description} onChange={set('description')} />
          </Field>
          <Checkbox
            label="الباقة متاحة للبيع"
            checked={form.is_active}
            onChange={(event) =>
              setForm((value) => ({ ...value, is_active: event.target.checked }))
            }
          />
        </form>
      </Modal>
    </>
  )
}

/** Pin a package on a church and compute the expiry from its period. */
function ActivateDialog({ plans, churches, defaultChurchId, onSaved }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({
    church_id: '',
    plan_id: '',
    started_on: today(),
    expiry_date: '',
  })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setForm({
      church_id: defaultChurchId ? String(defaultChurchId) : '',
      plan_id: plans[0] ? String(plans[0].id) : '',
      started_on: today(),
      expiry_date: '',
    })
  }, [open, defaultChurchId, plans])

  const submit = async () => {
    if (!form.church_id || !form.plan_id) return
    setSaving(true)
    try {
      await SaaSApi.activate(Number(form.church_id), {
        plan_id: Number(form.plan_id),
        started_on: form.started_on || null,
        expiry_date: form.expiry_date || null,
      })
      toast.success('تم تفعيل الباقة للكنيسة وحساب تاريخ الانتهاء.')
      setOpen(false)
      onSaved()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Button
        variant="primary"
        icon={<Icon name="check" size={16} />}
        onClick={() => setOpen(true)}
        disabled={plans.length === 0 || churches.length === 0}
      >
        تفعيل باقة لكنيسة
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="تفعيل باقة لكنيسة"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              إلغاء
            </Button>
            <Button variant="primary" loading={saving} onClick={submit}>
              تفعيل
            </Button>
          </>
        }
      >
        <div className="stack">
          <Field label="الكنيسة" required>
            <Select
              value={form.church_id}
              onChange={(event) => setForm((v) => ({ ...v, church_id: event.target.value }))}
            >
              <option value="">اختار الكنيسة</option>
              {churches.map((church) => (
                <option key={church.id} value={church.id}>
                  {church.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="الباقة" required>
            <Select
              value={form.plan_id}
              onChange={(event) => setForm((v) => ({ ...v, plan_id: event.target.value }))}
            >
              {plans.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.name} — {PERIOD_LABELS[plan.billing_period] || plan.billing_period} —{' '}
                  {plan.price} جنيه
                </option>
              ))}
            </Select>
          </Field>
          <div className="billing-form-grid">
            <Field label="تاريخ التفعيل" hint="منه بيتحسب الانتهاء">
              <Input
                type="date"
                dir="ltr"
                value={form.started_on}
                onChange={(event) => setForm((v) => ({ ...v, started_on: event.target.value }))}
              />
            </Field>
            <Field label="تاريخ انتهاء يدوي" hint="اتركه فاضي للاحتساب التلقائي">
              <Input
                type="date"
                dir="ltr"
                value={form.expiry_date}
                onChange={(event) => setForm((v) => ({ ...v, expiry_date: event.target.value }))}
              />
            </Field>
          </div>
        </div>
      </Modal>
    </>
  )
}

export default function SubscriptionPage() {
  usePageTitle('الاشتراك')
  const toast = useToast()
  const modal = useModal()
  const { user, currentRole, subscription: ownSubscription, refreshUser } = useAuth()
  const { churches, selectedChurchId } = useChurch()
  const [sub, setSub] = useState(ownSubscription)
  const [plans, setPlans] = useState([])
  const [features, setFeatures] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [expiry, setExpiry] = useState('')

  const role = currentRole || user?.role
  const owner = role === ROLES.SUPER_ADMIN
  const churchId = selectedChurchId || (churches.length === 1 ? churches[0].id : null)

  const load = useCallback(() => {
    setLoading(true)
    setError(null)
    // The owner sees the packages even before picking a church.
    if (owner && !churchId) {
      Promise.all([SaaPlanAPI.list(), SaaPlanAPI.features()])
        .then(([planRows, catalog]) => {
          setPlans(planRows || [])
          setFeatures(catalog || [])
        })
        .catch(setError)
        .finally(() => setLoading(false))
      return
    }
    const jobs = [
      SaaPlanAPI.list(),
      SaaPlanAPI.features(),
      SaaSApi.subscription(owner ? churchId : undefined),
    ]
    Promise.all(jobs)
      .then(([planRows, catalog, snapshot]) => {
        setPlans(planRows || [])
        setFeatures(catalog || [])
        if (snapshot) {
          setSub(snapshot)
          setExpiry(snapshot.expiry_date || '')
        }
      })
      .catch(setError)
      .finally(() => setLoading(false))
  }, [owner, churchId])

  useEffect(load, [load])

  const plan = sub?.plan
  const percent = useMemo(() => {
    if (!plan?.max_persons) return 0
    return Math.min(100, Math.round(((sub?.persons_count || 0) / plan.max_persons) * 100))
  }, [plan, sub])

  const saveExpiry = async () => {
    if (!sub) return
    try {
      const next = await SaaSApi.setExpiry(sub.church_id, expiry || null)
      setSub(next)
      setExpiry(next.expiry_date || '')
      toast.success('تم تحديث تاريخ الانتهاء.')
      refreshUser().catch(() => {})
    } catch (err) {
      toast.error(err.message)
    }
  }

  const removePlan = async (row) => {
    const ok = await modal.confirm({
      title: `حذف باقة «${row.name}»؟`,
      message: 'مش هينفع تحذفها لو فيه كنيسة مشتركة فيها.',
      confirmLabel: 'حذف',
      kind: 'danger',
    })
    if (!ok) return
    try {
      await SaaPlanAPI.remove(row.id)
      toast.success('تم حذف الباقة.')
      load()
    } catch (err) {
      toast.error(err.message)
    }
  }

  if (loading) return <Loading />
  if (error) return <ErrorState error={error} onRetry={load} />

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-head__title">الاشتراك والباقات</h1>
          <div className="page-head__sub">
            {sub ? sub.church_name : owner ? 'اختار كنيسة من الشريط العلوي' : 'حسابك مش مربوط بكنيسة'}
          </div>
        </div>
        {owner && (
          <div className="row" style={{ gap: 8 }}>
            <PlanDialog features={features} onSaved={load} />
            <ActivateDialog
              plans={plans.filter((row) => row.is_active)}
              churches={churches}
              defaultChurchId={churchId}
              onSaved={() => {
                load()
                refreshUser().catch(() => {})
              }}
            />
          </div>
        )}
      </div>

      {!sub ? (
        <EmptyState
          icon="church"
          title="مفيش اشتراك لعرضه"
          message={owner ? 'اختار كنيسة من الشريط العلوي عشان تشوف اشتراكها.' : 'كلّم إدارة المنصة.'}
        />
      ) : (
        <>
          <section className="billing-hero">
            <div className="billing-hero__main">
              <span className="billing-hero__label">الباقة الحالية</span>
              <div className="billing-hero__name">{plan ? plan.name : 'بدون باقة'}</div>
              <div className="billing-hero__meta">
                {plan ? (
                  <>
                    <span>{PERIOD_LABELS[plan.billing_period] || plan.billing_period}</span>
                    <span aria-hidden="true">·</span>
                    <span>{plan.price} جنيه</span>
                    <span aria-hidden="true">·</span>
                    <span>id #{plan.id}</span>
                  </>
                ) : (
                  <span>لسه محتاجة تفعيل</span>
                )}
              </div>
              <span className={`billing-status billing-status--${sub.status}`}>
                {STATUS_LABELS[sub.status] || sub.status}
              </span>
            </div>
            <div className="billing-hero__side">
              <div className="billing-fact">
                <span>تاريخ التفعيل</span>
                <b dir="ltr">{sub.started_on || '—'}</b>
              </div>
              <div className="billing-fact">
                <span>تاريخ الانتهاء</span>
                <b dir="ltr">{sub.expiry_date || '—'}</b>
              </div>
              <div className="billing-fact">
                <span>فاضل</span>
                <b>{sub.days_left == null ? 'بدون حد' : `${sub.days_left} يوم`}</b>
              </div>
            </div>
          </section>

          <section className="billing-grid">
            <article className="card billing-card">
              <header className="card__head">
                <div className="card__title">استهلاك الأشخاص</div>
                <span className="billing-muted">جدول persons</span>
              </header>
              <div className="card__body">
                <div className="billing-usage">
                  <b>{sub.persons_count}</b>
                  <span>/ {plan?.max_persons ?? 'بدون حد'}</span>
                </div>
                <div className="billing-bar" aria-hidden="true">
                  <span style={{ width: `${percent}%` }} />
                </div>
                <div className="billing-muted">
                  {sub.persons_remaining == null
                    ? 'الباقة مفتوحة بدون حد للأشخاص.'
                    : `فاضل ${sub.persons_remaining} شخص قبل ما توصل للحد.`}
                </div>
              </div>
            </article>

            <article className="card billing-card">
              <header className="card__head">
                <div className="card__title">الفيتشرز</div>
                <span className="billing-muted">
                  {(sub.features || []).filter((item) => item.enabled).length}/
                  {(sub.features || []).length} مفعّل
                </span>
              </header>
              <div className="card__body">
                <div className="billing-features">
                  {(sub.features || []).map((item) => (
                    <span
                      key={item.key}
                      className={`billing-feature${item.enabled ? ' is-on' : ''}`}
                      title={item.note}
                    >
                      <Icon name={item.enabled ? 'check' : 'close'} size={13} />
                      {item.label}
                    </span>
                  ))}
                </div>
              </div>
            </article>

            {owner && (
              <article className="card billing-card">
                <header className="card__head">
                  <div className="card__title">تعديل تاريخ الانتهاء</div>
                </header>
                <div className="card__body row" style={{ gap: 8 }}>
                  <Input
                    type="date"
                    dir="ltr"
                    value={expiry}
                    onChange={(event) => setExpiry(event.target.value)}
                  />
                  <Button variant="primary" onClick={saveExpiry}>
                    حفظ
                  </Button>
                </div>
              </article>
            )}
          </section>

          {sub.note && <div className="billing-note">{sub.note}</div>}
        </>
      )}

      {owner && (
        <section className="billing-plans">
          <div className="page-head">
            <div>
              <h2 className="billing-plans__title">الباقات</h2>
              <div className="page-head__sub">{plans.length} باقة</div>
            </div>
          </div>
          {plans.length === 0 ? (
            <EmptyState
              icon="star"
              title="مفيش باقات"
              message="أنشئ باقة شهرية وباقة سنوية، وكل واحدة ليها id لوحدها."
            />
          ) : (
            <div className="billing-plan-grid">
              {plans.map((row) => (
                <article className={`billing-plan${row.is_active ? '' : ' is-off'}`} key={row.id}>
                  <div className="billing-plan__top">
                    <div>
                      <div className="billing-plan__name">{row.name}</div>
                      <div className="billing-muted">
                        {PERIOD_LABELS[row.billing_period] || row.billing_period} · id #{row.id}
                      </div>
                    </div>
                    <div className="billing-plan__actions">
                      <PlanDialog plan={row} features={features} onSaved={load} />
                      <IconButton
                        icon={<Icon name="trash" size={16} />}
                        label="حذف الباقة"
                        danger
                        onClick={() => removePlan(row)}
                      />
                    </div>
                  </div>
                  <div className="billing-plan__price">
                    {row.price} <small>جنيه</small>
                  </div>
                  <div className="billing-muted">
                    أقصى عدد: {row.max_persons ?? 'بدون حد'} · {row.features?.length || 0} فيتشر
                  </div>
                  <div className="billing-plan__features">
                    {(row.features || []).slice(0, 6).map((key) => (
                      <span key={key} className="billing-chip">
                        {features.find((f) => f.key === key)?.label || key}
                      </span>
                    ))}
                    {(row.features?.length || 0) > 6 && (
                      <span className="billing-chip">+{row.features.length - 6}</span>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </>
  )
}
