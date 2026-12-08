import { useMemo, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useDebounced } from '../../hooks'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Field, Input, SearchInput, Select, Textarea } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { Table } from '../../components/ui/Table'
import { Toolbar, ToolbarSpacer } from '../../components/ui/Toolbar'
import { nextFridayISO, qtyWithUnit } from '../../lib/format'
import { useInvCategories, useInvItems, useInvRequestActions } from './useInventory'

/** «الوسائل المتاحة» — browse the store and build one request. */
export default function AvailableItems() {
  const toast = useToast()
  const { can, classes, currentClass } = useAuth()
  const staff = can.manageInventory()

  const [search, setSearch] = useState('')
  const query = useDebounced(search)
  const [categoryId, setCategoryId] = useState('')
  const [availableOnly, setAvailableOnly] = useState(true)
  const [cart, setCart] = useState({})
  const [sheetOpen, setSheetOpen] = useState(false)
  // افتراضي: الجمعة الجاية، وبيتعدّل عادي.
  const [neededDate, setNeededDate] = useState(() => nextFridayISO())
  const [classId, setClassId] = useState(currentClass ? String(currentClass) : '')
  const [purpose, setPurpose] = useState('')

  // طلب صنف مش موجود في المخزن: الخادم بيكتب الاسم بنفسه، وخادم الوسائل
  // بيضيفه للأصناف لو قبله.
  const [customOpen, setCustomOpen] = useState(false)
  const [customCategoryId, setCustomCategoryId] = useState('')
  const [customName, setCustomName] = useState('')
  const [customUnit, setCustomUnit] = useState('قطعة')
  const [customQty, setCustomQty] = useState('1')
  const [customNote, setCustomNote] = useState('')

  const categories = useInvCategories()
  const items = useInvItems({ q: query, categoryId, availableOnly })
  const { pending, create } = useInvRequestActions()

  const rows = useMemo(() => items.data || [], [items.data])
  // The cart keeps its own item snapshot, so changing the list filters never
  // drops a line the user already added.
  const cartLines = Object.values(cart)
  const cartCount = cartLines.reduce((sum, line) => sum + line.qty, 0)

  const setQty = (item, qty) => {
    const next = Math.max(0, Math.min(item.available, qty))
    setCart((current) => {
      const copy = { ...current }
      if (next <= 0) delete copy[item.id]
      else copy[item.id] = { item, qty: next }
      return copy
    })
  }

  const submit = async () => {
    if (!cartLines.length) return toast.error('السلة فاضية.')
    try {
      await create({
        neededDate: neededDate || undefined,
        classId: classId || undefined,
        purpose: purpose.trim() || undefined,
        lines: cartLines.map((line) => ({ itemId: line.item.id, qty: line.qty })),
      })
      toast.success('الطلب اتبعت لخادم الوسائل')
      setCart({})
      setPurpose('')
      setNeededDate(nextFridayISO())
      setSheetOpen(false)
      items.refetch()
    } catch (err) {
      toast.error(err)
      // Another request took the stock while this cart was open.
      if (err?.status === 422 || err?.status === 409) items.refetch()
    }
  }

  const submitCustom = async () => {
    if (!customName.trim()) return toast.error('اكتب اسم الصنف المطلوب.')
    if (!Number(customQty) || Number(customQty) < 1) return toast.error('حدد الكمية.')
    try {
      await create({
        neededDate: neededDate || undefined,
        classId: classId || undefined,
        purpose: purpose.trim() || undefined,
        customLines: [
          {
            name: customName.trim(),
            unit: customUnit.trim() || 'قطعة',
            categoryId: customCategoryId || null,
            qty: Number(customQty),
            note: customNote.trim() || undefined,
          },
        ],
      })
      toast.success('الطلب اتبعت لخادم الوسائل')
      setCustomName('')
      setCustomQty('1')
      setCustomNote('')
      setCustomOpen(false)
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <div className="inv-stack">
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="ابحث عن وسيلة..." />
        <ToolbarSpacer />
        <Button variant="secondary" onClick={() => setCustomOpen(true)}>
          مش لاقي حاجة؟ اطلب صنف
        </Button>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={availableOnly}
            onChange={(event) => setAvailableOnly(event.target.checked)}
          />
          <span>المتاح فقط</span>
        </label>
      </Toolbar>

      <div className="inv-chiprow" role="group" aria-label="التصنيفات">
        <button
          type="button"
          className={`inv-chip${!categoryId ? ' is-active' : ''}`}
          aria-pressed={!categoryId}
          onClick={() => setCategoryId('')}
        >
          الكل
        </button>
        {(categories.data || []).map((category) => (
          <button
            key={category.id}
            type="button"
            className={`inv-chip${String(category.id) === categoryId ? ' is-active' : ''}`}
            aria-pressed={String(category.id) === categoryId}
            onClick={() => setCategoryId(categoryId === String(category.id) ? '' : String(category.id))}
          >
            {category.name}
          </button>
        ))}
      </div>

      {items.loading && !items.data ? (
        <SkeletonRows rows={6} cols={5} />
      ) : items.error ? (
        <ErrorState error={items.error} onRetry={items.refetch} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon="inbox"
          title="مفيش وسائل"
          message="مفيش نتائج مطابقة. جرّب تمسح البحث أو تغيّر التصنيف."
          inline
        />
      ) : (
        <Table
          stackOnMobile
          rows={rows}
          rowKey={(row) => row.id}
          columns={[
            { key: 'name', label: 'الصنف', mobile: 'الصنف' },
            {
              key: 'categoryName',
              label: 'التصنيف',
              mobile: 'التصنيف',
              render: (row) => row.categoryName || '—',
            },
            {
              key: 'available',
              label: 'المتاح',
              mobile: 'المتاح',
              align: 'center',
              sortValue: (row) => row.available,
              render: (row) => (
                <span dir="ltr">{qtyWithUnit(row.available, row.unit)}</span>
              ),
            },
            ...(staff
              ? [
                  {
                    key: 'qtyOnHand',
                    label: 'الرصيد',
                    mobile: 'الرصيد',
                    align: 'center',
                    render: (row) => <span dir="ltr">{row.qtyOnHand}</span>,
                  },
                  {
                    key: 'reserved',
                    label: 'المحجوز',
                    mobile: 'المحجوز',
                    align: 'center',
                    render: (row) => <span dir="ltr">{row.reserved}</span>,
                  },
                ]
              : []),
            {
              key: 'state',
              label: 'الحالة',
              mobile: 'الحالة',
              sortable: false,
              render: (row) => (
                <span className="inv-badges">
                  {row.available <= 0 ? (
                    <Badge kind="neutral">خلص</Badge>
                  ) : row.isLow ? (
                    <Badge kind="gold">قليل</Badge>
                  ) : (
                    <Badge kind="green">متاح</Badge>
                  )}
                  {row.isReturnable && <Badge kind="blue">بيرجع</Badge>}
                </span>
              ),
            },
            {
              key: 'add',
              label: '',
              sortable: false,
              render: (row) => {
                const qty = cart[row.id]?.qty || 0
                if (row.available <= 0) return null
                if (!qty) {
                  return (
                    <Button
                      variant="secondary"
                      size="sm"
                      icon="＋"
                      onClick={() => setQty(row, 1)}
                      aria-label={`أضف ${row.name}`}
                    >
                      أضف
                    </Button>
                  )
                }
                return (
                  <div className="inv-stepper">
                    <button
                      type="button"
                      aria-label="أنقص"
                      onClick={() => setQty(row, qty - 1)}
                    >
                      −
                    </button>
                    <span dir="ltr">{qty}</span>
                    <button
                      type="button"
                      aria-label="زود"
                      onClick={() => setQty(row, qty + 1)}
                      disabled={qty >= row.available}
                    >
                      ＋
                    </button>
                  </div>
                )
              },
            },
          ]}
        />
      )}

      {cartLines.length > 0 && (
        <div className="inv-cartbar">
          <div className="inv-cartbar__summary">
            <strong>{cartLines.length}</strong> صنف · <strong>{cartCount}</strong> كمية
          </div>
          <div className="inv-cartbar__actions">
            <Button variant="secondary" size="sm" onClick={() => setCart({})}>
              تفريغ
            </Button>
            <Button variant="primary" onClick={() => setSheetOpen(true)}>
              استكمال الطلب
            </Button>
          </div>
        </div>
      )}

      {sheetOpen && (
        <Modal
          title="مراجعة الطلب"
          sub={`${cartLines.length} صنف`}
          onClose={() => setSheetOpen(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setSheetOpen(false)}>
                رجوع
              </Button>
              <Button variant="primary" loading={pending === 'create'} onClick={submit}>
                ابعت الطلب
              </Button>
            </>
          }
        >
          <div className="inv-form">
            <div className="inv-cart-lines">
              {cartLines.map(({ item, qty }) => (
                <div className="inv-cart-line" key={item.id}>
                  <span className="inv-cart-line__name">{item.name}</span>
                  <span className="muted small" dir="ltr">
                    {qtyWithUnit(qty, item.unit)}
                  </span>
                  <div className="inv-stepper">
                    <button type="button" aria-label="أنقص" onClick={() => setQty(item, qty - 1)}>
                      −
                    </button>
                    <span dir="ltr">{qty}</span>
                    <button
                      type="button"
                      aria-label="زود"
                      onClick={() => setQty(item, qty + 1)}
                      disabled={qty >= item.available}
                    >
                      ＋
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="inv-form__row">
              <Field label="تاريخ الاحتياج" hint="الجمعة الجاية — تقدر تغيّره">
                <Input
                  type="date"
                  value={neededDate}
                  onChange={(event) => setNeededDate(event.target.value)}
                />
              </Field>
              {classes.length > 0 && (
                <Field label="الفصل" hint="افتراضيًا فصلك">
                  <Select value={classId} onChange={(event) => setClassId(event.target.value)}>
                    <option value="">بدون فصل</option>
                    {classes.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {cls.name}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
            </div>

            <Field label="الغرض" hint="اختياري">
              <Textarea
                rows={3}
                value={purpose}
                onChange={(event) => setPurpose(event.target.value)}
                placeholder="مثال: حصة الأحد"
              />
            </Field>
          </div>
        </Modal>
      )}

      {customOpen && (
        <Modal
          title="طلب صنف مش موجود"
          sub="لو الطلب اتقبل، الصنف بيتضاف لأصناف الوسائل"
          onClose={() => setCustomOpen(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setCustomOpen(false)}>
                رجوع
              </Button>
              <Button variant="primary" loading={pending === 'create'} onClick={submitCustom}>
                ابعت الطلب
              </Button>
            </>
          }
        >
          <div className="inv-form">
            <div className="inv-form__row">
              <Field label="التصنيف" hint="اختياري">
                <Select
                  value={customCategoryId}
                  onChange={(event) => setCustomCategoryId(event.target.value)}
                >
                  <option value="">بدون تصنيف</option>
                  {(categories.data || []).map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="الوحدة" required>
                <Input
                  value={customUnit}
                  onChange={(event) => setCustomUnit(event.target.value)}
                  placeholder="ازازة / علبة / قطعة"
                />
              </Field>
              <Field label="الكمية" required>
                <Input
                  type="number"
                  min={1}
                  value={customQty}
                  onChange={(event) => setCustomQty(event.target.value)}
                />
              </Field>
            </div>

            <Field label="اسم الصنف المطلوب" required hint="مثال: فينول فيثالين">
              <Input
                value={customName}
                onChange={(event) => setCustomName(event.target.value)}
                placeholder="اكتب اسم الصنف اللي محتاجه"
              />
            </Field>

            <Field label="ملاحظة" hint="اختياري">
              <Textarea
                rows={2}
                value={customNote}
                onChange={(event) => setCustomNote(event.target.value)}
                placeholder="مثال: محتاجه لحصة الكيميا يوم الأحد"
              />
            </Field>
          </div>
        </Modal>
      )}
    </div>
  )
}
