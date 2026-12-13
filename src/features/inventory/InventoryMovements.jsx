import { useState } from 'react'
import { Badge } from '../../components/ui/Badge'
import { Input, Select } from '../../components/ui/Field'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { Table } from '../../components/ui/Table'
import { Toolbar, ToolbarSpacer } from '../../components/ui/Toolbar'
import { formatDateTime } from '../../lib/format'
import { useInvItems, useInvMovements } from './useInventory'

const TYPES = [
  { value: 'in', label: 'دخول', kind: 'green' },
  { value: 'out', label: 'خروج', kind: 'blue' },
  { value: 'return', label: 'رجوع', kind: 'navy' },
  { value: 'write_off', label: 'إتلاف', kind: 'red' },
  { value: 'adjust', label: 'تعديل رصيد', kind: 'gold' },
]

/** «الحركات» — every movement in and out of the store. */
export default function InventoryMovements() {
  const [itemId, setItemId] = useState('')
  const [type, setType] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const items = useInvItems({})
  const movements = useInvMovements({ itemId, type, dateFrom, dateTo })
  const rows = movements.data || []

  const typeOf = (value) => TYPES.find((row) => row.value === value) || { label: value, kind: 'neutral' }

  return (
    <div className="inv-stack">
      <Toolbar>
        <Select
          value={itemId}
          onChange={(event) => setItemId(event.target.value)}
          className="select--plain"
          aria-label="الصنف"
          searchable
          searchPlaceholder="ابحث عن صنف..."
        >
          <option value="">كل الأصناف</option>
          {(items.data || []).map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </Select>
        <Select
          value={type}
          onChange={(event) => setType(event.target.value)}
          className="select--plain"
          aria-label="نوع الحركة"
        >
          <option value="">كل الأنواع</option>
          {TYPES.map((row) => (
            <option key={row.value} value={row.value}>
              {row.label}
            </option>
          ))}
        </Select>
        <Input
          type="date"
          value={dateFrom}
          onChange={(event) => setDateFrom(event.target.value)}
          aria-label="من تاريخ"
          className="inv-filter"
        />
        <Input
          type="date"
          value={dateTo}
          onChange={(event) => setDateTo(event.target.value)}
          aria-label="إلى تاريخ"
          className="inv-filter"
        />
        <ToolbarSpacer />
        {(itemId || type || dateFrom || dateTo) && (
          <button
            type="button"
            className="btn-link"
            onClick={() => {
              setItemId('')
              setType('')
              setDateFrom('')
              setDateTo('')
            }}
          >
            مسح الفلاتر
          </button>
        )}
      </Toolbar>

      {movements.loading && !movements.data ? (
        <SkeletonRows rows={6} cols={6} />
      ) : movements.error ? (
        <ErrorState error={movements.error} onRetry={movements.refetch} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon="history"
          title="مفيش حركات"
          message="مفيش حركات مطابقة للفلاتر."
          inline
        />
      ) : (
        <Table
          stackOnMobile
          rows={rows}
          rowKey={(row) => row.id}
          columns={[
            {
              key: 'createdAt',
              label: 'التاريخ',
              mobile: 'التاريخ',
              render: (row) => formatDateTime(row.createdAt),
            },
            { key: 'itemName', label: 'الصنف', mobile: 'الصنف' },
            {
              key: 'type',
              label: 'النوع',
              mobile: 'النوع',
              sortable: false,
              render: (row) => {
                const chip = typeOf(row.type)
                return <Badge kind={chip.kind}>{chip.label}</Badge>
              },
            },
            {
              key: 'qty',
              label: 'الكمية',
              mobile: 'الكمية',
              align: 'center',
              render: (row) => (
                <span dir="ltr" className={row.qty < 0 ? 'inv-qty--out' : 'inv-qty--in'}>
                  {row.qty > 0 ? `+${row.qty}` : row.qty}
                </span>
              ),
            },
            {
              key: 'personName',
              label: 'الشخص',
              mobile: 'الشخص',
              render: (row) => row.personName || '—',
            },
            {
              key: 'createdByName',
              label: 'المسجّل',
              mobile: 'المسجّل',
              render: (row) => row.createdByName || '—',
            },
            {
              key: 'note',
              label: 'الملاحظة',
              mobile: 'الملاحظة',
              render: (row) => row.note || '—',
            },
          ]}
        />
      )}
    </div>
  )
}
