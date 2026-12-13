import { useState } from 'react'
import { useToast } from '../../context/ToastContext'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Checkbox, Field, Input, Select, Textarea } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { useQuery } from '../../hooks'
import { InvItemAPI } from '../../lib/endpoints'
import { formatDate, formatDateTime } from '../../lib/format'
import { useInvItems, useInvStoreActions } from './useInventory'

const MOVEMENT_LABELS = {
  in: 'دخول',
  out: 'خروج',
  return: 'رجوع',
  write_off: 'إتلاف',
  adjust: 'تعديل رصيد',
}

const REQUEST_LABELS = {
  pending: 'في الانتظار',
  approved: 'اتقبل',
  rejected: 'اترفض',
  cancelled: 'اتلغى',
  completed: 'اتسلّم',
}

/* ------------------------------------------------------------- item form */
export function ItemDialog({ item, categories, locations = [], onClose, onSaved }) {
  const toast = useToast()
  const { pending, createItem, updateItem, createCategory } = useInvStoreActions()
  const [name, setName] = useState(item?.name || '')
  const [categoryId, setCategoryId] = useState(item?.categoryId ? String(item.categoryId) : '')
  const [unit, setUnit] = useState(item?.unit || 'قطعة')
  const [isReturnable, setIsReturnable] = useState(item ? item.isReturnable : true)
  const [threshold, setThreshold] = useState(
    item?.lowStockThreshold != null ? String(item.lowStockThreshold) : '',
  )
  const [locationId, setLocationId] = useState(
    item?.locationId ? String(item.locationId) : '',
  )
  const [description, setDescription] = useState(item?.description || '')
  const [initialQty, setInitialQty] = useState('0')
  const [newCategory, setNewCategory] = useState('')
  const [addingCategory, setAddingCategory] = useState(false)

  const addCategory = async () => {
    if (!newCategory.trim()) return
    try {
      const saved = await createCategory(newCategory.trim())
      toast.success('التصنيف اتضاف')
      setCategoryId(String(saved.id))
      setNewCategory('')
      setAddingCategory(false)
      onSaved?.({ categoriesOnly: true })
    } catch (err) {
      toast.error(err)
    }
  }

  const submit = async (event) => {
    event.preventDefault()
    if (!name.trim()) return toast.error('اسم الصنف مطلوب.')
    const body = {
      name: name.trim(),
      categoryId: categoryId ? Number(categoryId) : null,
      unit: unit.trim() || 'قطعة',
      isReturnable,
      lowStockThreshold: threshold === '' ? null : Number(threshold),
      locationId: locationId ? Number(locationId) : null,
      description: description.trim(),
    }

    try {
      if (item) await updateItem(item.id, body)
      else await createItem({ ...body, initialQty: Number(initialQty) || 0 })
      toast.success(item ? 'الصنف اتعدل' : 'الصنف اتضاف')
      onSaved?.()
      onClose?.()
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <Modal
      title={item ? 'تعديل الصنف' : 'صنف جديد'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" form="item-form" variant="primary" loading={pending === 'item'}>
            حفظ
          </Button>
        </>
      }
    >
      <form id="item-form" className="inv-form" onSubmit={submit}>
        <Field label="الاسم" required>
          <Input value={name} onChange={(event) => setName(event.target.value)} />
        </Field>

        <Field label="التصنيف">
          <div className="inv-inline">
            <Select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
              <option value="">بدون تصنيف</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
            <Button variant="secondary" size="sm" onClick={() => setAddingCategory((v) => !v)}>
              تصنيف جديد
            </Button>
          </div>
          {addingCategory && (
            <div className="inv-inline">
              <Input
                value={newCategory}
                onChange={(event) => setNewCategory(event.target.value)}
                placeholder="اسم التصنيف"
              />
              <Button
                variant="primary"
                size="sm"
                loading={pending === 'category'}
                onClick={addCategory}
              >
                إضافة
              </Button>
            </div>
          )}
        </Field>

        <div className="inv-form__row">
          <Field label="الوحدة" required>
            <Input value={unit} onChange={(event) => setUnit(event.target.value)} />
          </Field>
          <Field label="حد التنبيه" hint="يظهر «قليل» عند الوصول له">
            <Input
              type="number"
              min={0}
              value={threshold}
              onChange={(event) => setThreshold(event.target.value)}
            />
          </Field>
          {!item && (
            <Field label="رصيد ابتدائي">
              <Input
                type="number"
                min={0}
                value={initialQty}
                onChange={(event) => setInitialQty(event.target.value)}
              />
            </Field>
          )}
        </div>

        <Field label="المكان" hint="مكان التخزين في المخزن">
          <Select
            value={locationId}
            onChange={(event) => setLocationId(event.target.value)}
          >
            <option value="">بدون مكان</option>
            {locations.map((place) => (
              <option key={place.id} value={place.id}>
                {place.name}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="الوصف">
          <Textarea
            rows={2}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>

        <Checkbox
          label="بيرجع بعد الاستخدام (عهدة)"
          checked={isReturnable}
          onChange={(event) => setIsReturnable(event.target.checked)}
        />
      </form>
    </Modal>
  )
}

/* ------------------------------------------------------------- stock in */
export function StockInDialog({ presetItem, locations = [], onClose, onSaved }) {
  const toast = useToast()
  const { pending, stockIn } = useInvStoreActions()
  const items = useInvItems({})
  const options = items.data || []
  const [lines, setLines] = useState([
    { key: 1, itemId: presetItem ? String(presetItem.id) : '', qty: '1' },
  ])
  const [note, setNote] = useState('')
  // المكان اللي البضاعة الجديدة بتتحط فيه — بيتسجل على الحركة وعلى الصنف.
  const [locationId, setLocationId] = useState(
    presetItem?.locationId ? String(presetItem.locationId) : '',
  )

  const setLine = (key, patch) =>
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)))
  const addLine = () =>
    setLines((current) => [
      ...current,
      { key: Date.now(), itemId: current[0]?.itemId || '', qty: '1' },
    ])
  const removeLine = (key) =>
    setLines((current) => (current.length > 1 ? current.filter((line) => line.key !== key) : current))

  const submit = async () => {
    const valid = lines
      .filter((line) => line.itemId && Number(line.qty) > 0)
      .map((line) => ({ itemId: Number(line.itemId), qty: Number(line.qty) }))
    if (!valid.length) return toast.error('ضيف صنف وكمية.')
    if (new Set(valid.map((line) => line.itemId)).size !== valid.length) {
      return toast.error('مفيش صنف مكرر في نفس الحركة.')
    }
    try {
      await stockIn({
        note: note.trim() || undefined,
        locationId: locationId || undefined,
        lines: valid,
      })
      toast.success('الكمية دخلت المخزن')
      onSaved?.()
      onClose?.()
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <Modal
      title="إدخال كمية"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button variant="primary" loading={pending === 'stock'} onClick={submit}>
            إدخال
          </Button>
        </>
      }
    >
      <div className="inv-form">
        {lines.map((line) => (
          <div className="inv-inline" key={line.key}>
            <Select
              value={line.itemId}
              onChange={(event) => setLine(line.key, { itemId: event.target.value })}
              aria-label="الصنف"
              searchable
              searchPlaceholder="ابحث عن صنف..."
            >
              <option value="">اختار الصنف</option>
              {options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name} ({option.unit})
                </option>
              ))}
            </Select>
            <Input
              type="number"
              min={1}
              value={line.qty}
              onChange={(event) => setLine(line.key, { qty: event.target.value })}
              aria-label="الكمية"
              style={{ maxWidth: 100 }}
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => removeLine(line.key)}
              disabled={lines.length === 1}
            >
              حذف
            </Button>
          </div>
        ))}

        <Button variant="secondary" size="sm" onClick={addLine}>
          + سطر تاني
        </Button>

        <Field label="مكان التخزين" hint="فين اتحطت البضاعة">
          <Select
            value={locationId}
            onChange={(event) => setLocationId(event.target.value)}
            searchable
            searchPlaceholder="ابحث عن مكان..."
          >
            <option value="">بدون مكان</option>
            {locations.map((place) => (
              <option key={place.id} value={place.id}>
                {place.name}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="ملاحظة" hint="اختياري">
          <Input value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>
      </div>
    </Modal>
  )
}

/* --------------------------------------------------------- adjust / off */
export function AdjustDialog({ item, onClose, onSaved }) {
  const toast = useToast()
  const { pending, adjust } = useInvStoreActions()
  const [newQty, setNewQty] = useState(String(item.qtyOnHand))
  const [reason, setReason] = useState('')

  const submit = (event) => {
    event.preventDefault()
    if (reason.trim() === '') return toast.error('سبب التعديل مطلوب.')
    adjust(item.id, { newQty: Number(newQty), reason: reason.trim() })
      .then(() => {
        toast.success('الرصيد اتظبط')
        onSaved?.()
        onClose?.()
      })
      .catch((err) => toast.error(err))
  }

  return (
    <Modal
      title="ضبط الرصيد"
      sub={item.name}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" form="adjust-form" variant="primary" loading={pending === 'adjust'}>
            حفظ
          </Button>
        </>
      }
    >
      <form id="adjust-form" className="inv-form" onSubmit={submit}>
        <Field label="الكمية الفعلية" required>
          <Input
            type="number"
            min={0}
            value={newQty}
            onChange={(event) => setNewQty(event.target.value)}
          />
        </Field>
        <Field label="سبب التعديل" required>
          <Textarea
            rows={3}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </Field>
        <div className="muted small">
          الرصيد الحالي <span dir="ltr">{item.qtyOnHand}</span> {item.unit}، والمحجوز{' '}
          <span dir="ltr">{item.reserved}</span>.
        </div>
      </form>
    </Modal>
  )
}

export function WriteOffDialog({ item, onClose, onSaved }) {
  const toast = useToast()
  const { pending, writeOff } = useInvStoreActions()
  const [qty, setQty] = useState('1')
  const [reason, setReason] = useState('')

  const submit = (event) => {
    event.preventDefault()
    if (Number(qty) < 1) return toast.error('حدد كمية.')
    if (!reason.trim()) return toast.error('سبب الإتلاف مطلوب.')
    writeOff(item.id, { qty: Number(qty), reason: reason.trim() })
      .then(() => {
        toast.success('الإتلاف اتسجل')
        onSaved?.()
        onClose?.()
      })
      .catch((err) => toast.error(err))
  }

  return (
    <Modal
      title="إتلاف كمية"
      sub={`${item.name} — المتاح ${item.available}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button
            type="submit"
            form="writeoff-form"
            variant="solid-danger"
            loading={pending === 'writeoff'}
          >
            تسجيل الإتلاف
          </Button>
        </>
      }
    >
      <form id="writeoff-form" className="inv-form" onSubmit={submit}>
        <Field label="الكمية" required>
          <Input
            type="number"
            min={1}
            max={item.available}
            value={qty}
            onChange={(event) => setQty(event.target.value)}
          />
        </Field>
        <Field label="السبب" required>
          <Textarea rows={3} value={reason} onChange={(event) => setReason(event.target.value)} />
        </Field>
      </form>
    </Modal>
  )
}

/* ----------------------------------------------------------- item history */
/**
 * ItemHistoryDialog — the whole life of one item: every movement, every request
 * on it and every handover/return, plus what is on hand, reserved and out.
 */
export function ItemHistoryDialog({ item, onClose }) {
  const { data, loading, error, refetch } = useQuery(
    () => InvItemAPI.history(item.id),
    [item.id],
  )
  const totals = data?.totals || {}
  const movements = data?.movements || []
  const requests = data?.requests || []
  const issues = data?.issues || []

  return (
    <Modal
      open
      size="lg"
      title={item.name}
      sub="كل تاريخ الصنف: دخوله، مين طلبه، خرج ورجع، والباقي منه"
      onClose={onClose}
    >
      {loading && !data ? (
        <SkeletonRows rows={5} cols={3} />
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : (
        <div className="inv-stack">
          <div className="inv-stats inv-stats--compact">
            <div className="inv-stat">
              <span className="inv-stat__value" dir="ltr">{totals.qty_on_hand ?? 0}</span>
              <span className="inv-stat__label">الرصيد الحالي</span>
            </div>
            <div className="inv-stat">
              <span className="inv-stat__value" dir="ltr">{totals.reserved ?? 0}</span>
              <span className="inv-stat__label">محجوز</span>
            </div>
            <div className="inv-stat">
              <span className="inv-stat__value" dir="ltr">{totals.available ?? 0}</span>
              <span className="inv-stat__label">متاح</span>
            </div>
            <div className="inv-stat">
              <span className="inv-stat__value" dir="ltr">{totals.held ?? 0}</span>
              <span className="inv-stat__label">مع الخدام</span>
            </div>
            <div className="inv-stat">
              <span className="inv-stat__value" dir="ltr">{totals.total_in ?? 0}</span>
              <span className="inv-stat__label">إجمالي الداخل</span>
            </div>
            <div className="inv-stat">
              <span className="inv-stat__value" dir="ltr">{totals.total_out ?? 0}</span>
              <span className="inv-stat__label">إجمالي الخارج</span>
            </div>
          </div>

          <section>
            <h4 className="inv-history__title">الطلبات عليه ({requests.length})</h4>
            {requests.length === 0 ? (
              <p className="muted small">محدش طلب الصنف ده لسه.</p>
            ) : (
              <ul className="inv-history__list">
                {requests.map((row) => (
                  <li key={row.request_id}>
                    <span className="inv-history__main">
                      طلب #{row.request_id} — {row.requested_by_name || 'بدون اسم'}
                    </span>
                    <span className="muted small">
                      {formatDateTime(row.requested_at)}
                      {row.needed_date
                        ? ` · محتاجه ${formatDate(row.needed_date, { withDay: false })}`
                        : ''}
                    </span>
                    <span className="inv-history__qty" dir="ltr">
                      مطلوب {row.qty_requested}
                      {row.qty_approved != null ? ` · مقبول ${row.qty_approved}` : ''}
                      {row.qty_issued ? ` · اتسلّم ${row.qty_issued}` : ''}
                    </span>
                    <Badge kind={row.status === 'rejected' ? 'neutral' : 'blue'}>
                      {REQUEST_LABELS[row.status] || row.status}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h4 className="inv-history__title">التسليمات والاسترجاع ({issues.length})</h4>
            {issues.length === 0 ? (
              <p className="muted small">الصنف ده ما اتسلّمش لحد لسه.</p>
            ) : (
              <ul className="inv-history__list">
                {issues.map((row) => (
                  <li key={row.issue_id}>
                    <span className="inv-history__main">
                      {row.person_name || '—'}
                      {row.voided_at && <Badge kind="neutral">ملغي</Badge>}
                    </span>
                    <span className="muted small">
                      استلم {formatDateTime(row.issued_at)} · سجّله {row.issued_by_name || '—'}
                      {row.expected_return_date
                        ? ` · الرجوع المتوقع ${formatDate(row.expected_return_date, { withDay: false })}`
                        : ''}
                    </span>
                    <span className="inv-history__qty" dir="ltr">
                      {row.qty} · رجع {row.qty_returned} · ضايع {row.qty_lost} · باقي {row.remaining}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h4 className="inv-history__title">الحركات ({movements.length})</h4>
            {movements.length === 0 ? (
              <p className="muted small">مفيش حركات على الصنف.</p>
            ) : (
              <ul className="inv-history__list">
                {movements.map((row) => (
                  <li key={row.id}>
                    <span className="inv-history__main">
                      {MOVEMENT_LABELS[row.type] || row.type}
                    </span>
                    <span className="muted small">
                      {formatDateTime(row.created_at)} · {row.created_by_name || '—'}
                      {row.person_name ? ` · ${row.person_name}` : ''}
                    </span>
                    <span
                      className={`inv-history__qty ${row.qty < 0 ? 'inv-qty--out' : 'inv-qty--in'}`}
                      dir="ltr"
                    >
                      {row.qty > 0 ? `+${row.qty}` : row.qty}
                    </span>
                    {row.note && <span className="muted small">{row.note}</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </Modal>
  )
}

/* -------------------------------------------------------------- locations */
export function LocationsDialog({ locations, onClose, onChanged }) {
  const toast = useToast()
  const { pending, createLocation, updateLocation, removeLocation } = useInvStoreActions()
  const [name, setName] = useState('')
  const [editing, setEditing] = useState(null)
  const [editName, setEditName] = useState('')

  const add = async () => {
    if (!name.trim()) return
    try {
      await createLocation({ name: name.trim() })
      toast.success('المكان اتضاف')
      setName('')
      onChanged?.()
    } catch (err) {
      toast.error(err)
    }
  }

  const saveEdit = async () => {
    if (!editName.trim()) return
    try {
      await updateLocation(editing.id, { name: editName.trim() })
      toast.success('المكان اتعدل')
      setEditing(null)
      onChanged?.()
    } catch (err) {
      toast.error(err)
    }
  }

  const remove = async (place) => {
    try {
      await removeLocation(place.id)
      toast.success('المكان اتحذف')
      onChanged?.()
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <Modal title="أماكن التخزين" onClose={onClose}>
      <div className="inv-form">
        <div className="inv-inline">
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="مكان جديد (مثال: رف الكيميا)"
          />
          <Button variant="primary" loading={pending === 'location'} onClick={add}>
            إضافة
          </Button>
        </div>

        {locations.length === 0 ? (
          <EmptyState icon="list" title="مفيش أماكن" message="ضيف أول مكان تخزين." inline />
        ) : (
          <div className="inv-category-list">
            {locations.map((place) => (
              <div className="inv-category" key={place.id}>
                {editing?.id === place.id ? (
                  <>
                    <Input
                      value={editName}
                      onChange={(event) => setEditName(event.target.value)}
                    />
                    <Button
                      variant="primary"
                      size="sm"
                      loading={pending === 'location'}
                      onClick={saveEdit}
                    >
                      حفظ
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => setEditing(null)}>
                      إلغاء
                    </Button>
                  </>
                ) : (
                  <>
                    <span className="inv-category__name">{place.name}</span>
                    <span className="muted small">
                      <span dir="ltr">{place.itemsCount}</span> صنف
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setEditing(place)
                        setEditName(place.name)
                      }}
                    >
                      تعديل
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => remove(place)}>
                      حذف
                    </Button>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  )
}

/* ------------------------------------------------------------- categories */
export function CategoriesDialog({ categories, onClose, onChanged }) {
  const toast = useToast()
  const { pending, createCategory, updateCategory, removeCategory } = useInvStoreActions()
  const [name, setName] = useState('')
  const [editing, setEditing] = useState(null)
  const [editName, setEditName] = useState('')

  const add = async () => {
    if (!name.trim()) return
    try {
      await createCategory(name.trim())
      toast.success('التصنيف اتضاف')
      setName('')
      onChanged?.()
    } catch (err) {
      toast.error(err)
    }
  }

  const saveEdit = async () => {
    if (!editName.trim()) return
    try {
      await updateCategory(editing.id, editName.trim())
      toast.success('التصنيف اتعدل')
      setEditing(null)
      onChanged?.()
    } catch (err) {
      toast.error(err)
    }
  }

  const remove = async (category) => {
    try {
      await removeCategory(category.id)
      toast.success('التصنيف اتحذف')
      onChanged?.()
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <Modal title="التصنيفات" onClose={onClose}>
      <div className="inv-form">
        <div className="inv-inline">
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="تصنيف جديد"
          />
          <Button variant="primary" loading={pending === 'category'} onClick={add}>
            إضافة
          </Button>
        </div>

        {categories.length === 0 ? (
          <EmptyState icon="list" title="مفيش تصنيفات" message="ضيف أول تصنيف." inline />
        ) : (
          <div className="inv-category-list">
            {categories.map((category) => (
              <div className="inv-category" key={category.id}>
                {editing?.id === category.id ? (
                  <>
                    <Input
                      value={editName}
                      onChange={(event) => setEditName(event.target.value)}
                    />
                    <Button variant="primary" size="sm" loading={pending === 'category'} onClick={saveEdit}>
                      حفظ
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => setEditing(null)}>
                      إلغاء
                    </Button>
                  </>
                ) : (
                  <>
                    <span className="inv-category__name">{category.name}</span>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setEditing(category)
                        setEditName(category.name)
                      }}
                    >
                      تعديل
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => remove(category)}>
                      حذف
                    </Button>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  )
}
