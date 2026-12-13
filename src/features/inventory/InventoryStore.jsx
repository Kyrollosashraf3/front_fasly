import { useState } from 'react'
import { useToast } from '../../context/ToastContext'
import { useDebounced } from '../../hooks'
import { Badge } from '../../components/ui/Badge'
import { Button, IconButton } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { Checkbox, SearchInput, Select } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { Table } from '../../components/ui/Table'
import { Toolbar, ToolbarSpacer } from '../../components/ui/Toolbar'
import { qtyWithUnit } from '../../lib/format'
import {
  AdjustDialog,
  CategoriesDialog,
  ItemDialog,
  ItemHistoryDialog,
  LocationsDialog,
  StockInDialog,
  WriteOffDialog,
} from './StoreDialogs'
import {
  useInvCategories,
  useInvItems,
  useInvLocations,
  useInvStoreActions,
  useInvSummary,
} from './useInventory'

/** «المخزن» — items, stock movements from the storekeeper's side. */
export default function InventoryStore({ onOpenTab }) {
  const toast = useToast()
  const [search, setSearch] = useState('')
  const query = useDebounced(search)
  const [categoryId, setCategoryId] = useState('')
  const [lowOnly, setLowOnly] = useState(false)

  const [itemDialog, setItemDialog] = useState(null)
  const [stockDialog, setStockDialog] = useState(null)
  const [adjusting, setAdjusting] = useState(null)
  const [writingOff, setWritingOff] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [viewing, setViewing] = useState(null)
  const [categoriesOpen, setCategoriesOpen] = useState(false)
  const [locationsOpen, setLocationsOpen] = useState(false)

  const summary = useInvSummary()
  const categories = useInvCategories()
  const locations = useInvLocations()
  const items = useInvItems({ q: query, categoryId, lowStock: lowOnly })
  const { pending, removeItem } = useInvStoreActions()

  const rows = items.data || []
  const counts = summary.data || {}

  const refreshAll = () => {
    items.refetch()
    summary.refetch()
    categories.refetch()
    locations.refetch()
  }

  const doDelete = async () => {
    try {
      await removeItem(deleting.id)
      toast.success('الصنف اتحذف')
      setDeleting(null)
      refreshAll()
    } catch (err) {
      toast.error(err)
    }
  }

  const counters = [
    { key: 'items', label: 'أصناف', value: counts.itemsCount, onClick: () => { setLowOnly(false); setCategoryId(''); setSearch('') } },
    { key: 'low', label: 'قليل', value: counts.lowStockCount, onClick: () => setLowOnly(true) },
    { key: 'pending', label: 'طلبات في الانتظار', value: counts.pendingRequests, onClick: () => onOpenTab?.('requests') },
    { key: 'approved', label: 'مستنية تسليم', value: counts.approvedWaitingIssue, onClick: () => onOpenTab?.('requests') },
    { key: 'out', label: 'ما لم يرجع', value: counts.outstandingLines, onClick: () => onOpenTab?.('outstanding') },
    { key: 'overdue', label: 'متأخر', value: counts.overdueLines, onClick: () => onOpenTab?.('outstanding') },
  ]

  return (
    <div className="inv-stack">
      <div className="inv-stats">
        {counters.map((counter) => (
          <button type="button" className="inv-stat" key={counter.key} onClick={counter.onClick}>
            <span className="inv-stat__value" dir="ltr">
              {counter.value ?? 0}
            </span>
            <span className="inv-stat__label">{counter.label}</span>
          </button>
        ))}
      </div>

      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="ابحث عن صنف..." />
        <Select
          value={categoryId}
          onChange={(event) => setCategoryId(event.target.value)}
          className="select--plain"
          aria-label="التصنيف"
          searchable
          searchPlaceholder="ابحث في التصنيفات..."
        >
          <option value="">كل التصنيفات</option>
          {(categories.data || []).map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </Select>
        <Checkbox
          label="القليل فقط"
          checked={lowOnly}
          onChange={(event) => setLowOnly(event.target.checked)}
        />
        <ToolbarSpacer />
        <Button variant="secondary" onClick={() => setCategoriesOpen(true)}>
          التصنيفات
        </Button>
        <Button variant="secondary" onClick={() => setLocationsOpen(true)}>
          الأماكن
        </Button>
        <Button variant="secondary" onClick={() => setStockDialog({})}>
          إدخال كمية
        </Button>
        <Button variant="primary" icon="＋" onClick={() => setItemDialog({ item: null })}>
          صنف جديد
        </Button>
      </Toolbar>

      {items.loading && !items.data ? (
        <SkeletonRows rows={7} cols={6} />
      ) : items.error ? (
        <ErrorState error={items.error} onRetry={items.refetch} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon="inbox"
          title="مفيش أصناف"
          message="ضيف أول صنف للمخزن، أو امسح الفلاتر."
          inline
        />
      ) : (
        <Table
          stackOnMobile
          rows={rows}
          rowKey={(row) => row.id}
          columns={[
            {
              key: 'name',
              label: 'الصنف',
              mobile: 'الصنف',
              render: (row) => (
                <div className="inv-item-name">
                  <span>{row.name}</span>
                  {row.isLow && <Badge kind="gold">قليل</Badge>}
                </div>
              ),
            },
            {
              key: 'categoryName',
              label: 'التصنيف',
              mobile: 'التصنيف',
              render: (row) => row.categoryName || '—',
            },
            {
              key: 'location',
              label: 'المكان',
              mobile: 'المكان',
              render: (row) => row.locationName || '—',
            },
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
            {
              key: 'available',
              label: 'المتاح',
              mobile: 'المتاح',
              align: 'center',
              render: (row) => <span dir="ltr">{qtyWithUnit(row.available, row.unit)}</span>,
            },
            {
              key: 'isReturnable',
              label: 'بيرجع؟',
              mobile: 'بيرجع؟',
              align: 'center',
              render: (row) => (
                <Badge kind={row.isReturnable ? 'blue' : 'neutral'}>
                  {row.isReturnable ? 'بيرجع' : 'مرة واحدة'}
                </Badge>
              ),
            },
            {
              key: 'actions',
              label: '',
              sortable: false,
              render: (row) => (
                <div className="inv-actions">
                  <IconButton
                    icon={<Icon name="eye" size={16} />}
                    label="كل تاريخ الصنف"
                    onClick={() => setViewing(row)}
                  />
                  <IconButton
                    icon={<Icon name="edit" size={16} />}
                    label="تعديل الصنف"
                    onClick={() => setItemDialog({ item: row })}
                  />
                  <IconButton
                    icon={<Icon name="plus" size={16} />}
                    label="إدخال كمية"
                    onClick={() => setStockDialog({ item: row })}
                  />
                  <IconButton
                    icon={<Icon name="refresh" size={16} />}
                    label="ضبط الرصيد"
                    onClick={() => setAdjusting(row)}
                  />
                  <IconButton
                    icon={<Icon name="alert" size={16} />}
                    label="إتلاف كمية"
                    onClick={() => setWritingOff(row)}
                  />
                  <IconButton
                    icon={<Icon name="trash" size={16} />}
                    label="حذف الصنف"
                    danger
                    onClick={() => setDeleting(row)}
                  />
                </div>
              ),
            },
          ]}
        />
      )}

      {itemDialog && (
        <ItemDialog
          item={itemDialog.item}
          categories={categories.data || []}
          locations={locations.data || []}
          onClose={() => setItemDialog(null)}
          onSaved={refreshAll}
        />
      )}

      {stockDialog && (
        <StockInDialog
          presetItem={stockDialog.item}
          locations={locations.data || []}
          onClose={() => setStockDialog(null)}
          onSaved={refreshAll}
        />
      )}

      {adjusting && (
        <AdjustDialog item={adjusting} onClose={() => setAdjusting(null)} onSaved={refreshAll} />
      )}

      {viewing && (
        <ItemHistoryDialog item={viewing} onClose={() => setViewing(null)} />
      )}

      {writingOff && (
        <WriteOffDialog item={writingOff} onClose={() => setWritingOff(null)} onSaved={refreshAll} />
      )}

      {categoriesOpen && (
        <CategoriesDialog
          categories={categories.data || []}
          onClose={() => setCategoriesOpen(false)}
          onChanged={refreshAll}
        />
      )}

      {locationsOpen && (
        <LocationsDialog
          locations={locations.data || []}
          onClose={() => setLocationsOpen(false)}
          onChanged={refreshAll}
        />
      )}

      {deleting && (
        <Modal
          size="sm"
          title="حذف الصنف"
          onClose={() => setDeleting(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setDeleting(null)}>
                رجوع
              </Button>
              <Button variant="solid-danger" loading={pending === 'item'} onClick={doDelete}>
                حذف
              </Button>
            </>
          }
        >
          <p className="muted">
            هيتأرشف «{deleting.name}» مش هيتمسح من الحركات القديمة. متأكد؟
          </p>
        </Modal>
      )}
    </div>
  )
}
