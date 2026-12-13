import { useMemo, useState } from 'react'
import { useToast } from '../../context/ToastContext'
import { useQuery } from '../../hooks'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Checkbox, Input, SearchInput, Select } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { SearchSelect } from '../../components/ui/SearchSelect'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { Table } from '../../components/ui/Table'
import { Toolbar, ToolbarSpacer } from '../../components/ui/Toolbar'
import { InvIssueAPI } from '../../lib/endpoints'
import { formatDate, qtyWithUnit } from '../../lib/format'
import { normalizeSearch } from '../../lib/search'
import {
  useInvIssueActions,
  useInvItems,
  useInvOutstanding,
  useTeacherOptions,
} from './useInventory'

/** «ما لم يرجع» — grouped per servant, with partial returns. */
export default function InventoryOutstanding() {
  const [personId, setPersonId] = useState('')
  const [itemId, setItemId] = useState('')
  const [overdue, setOverdue] = useState(false)
  const [search, setSearch] = useState('')
  const [returning, setReturning] = useState(null)

  const teacherOptions = useTeacherOptions()
  const items = useInvItems({})
  const outstanding = useInvOutstanding({ personId, itemId, overdue })
  const rows = useMemo(() => outstanding.data || [], [outstanding.data])

  const groups = useMemo(() => {
    const query = normalizeSearch(search)
    const map = new Map()
    for (const row of rows) {
      if (query && !normalizeSearch(row.personName).includes(query)) continue
      if (!map.has(row.personId)) {
        map.set(row.personId, { personId: row.personId, personName: row.personName, rows: [] })
      }
      map.get(row.personId).rows.push(row)
    }
    return [...map.values()]
  }, [rows, search])

  return (
    <div className="inv-stack">
      <Toolbar>
        <SearchSelect
          value={personId}
          onChange={setPersonId}
          options={teacherOptions}
          placeholder="كل الخدام"
          className="inv-filter"
        />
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
        <Checkbox
          label="المتأخر فقط"
          checked={overdue}
          onChange={(event) => setOverdue(event.target.checked)}
        />
        <SearchInput value={search} onChange={setSearch} placeholder="ابحث بالاسم..." />
        <ToolbarSpacer />
        {(personId || itemId || overdue || search) && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setPersonId('')
              setItemId('')
              setOverdue(false)
              setSearch('')
            }}
          >
            مسح الفلاتر
          </Button>
        )}
      </Toolbar>

      {outstanding.loading && !outstanding.data ? (
        <SkeletonRows rows={6} cols={5} />
      ) : outstanding.error ? (
        <ErrorState error={outstanding.error} onRetry={outstanding.refetch} />
      ) : groups.length === 0 ? (
        <EmptyState
          icon="clipboard"
          title="كل حاجة رجعت"
          message="مفيش حاجة مسلّمة ولسه ما رجعتش."
          inline
        />
      ) : (
        <div className="inv-outstanding">
          {groups.map((group) => (
            <section className="inv-panel" key={group.personId}>
              <div className="inv-panel__head">
                <h3>
                  {group.personName}{' '}
                  <span className="muted small">({group.rows.length} صنف)</span>
                </h3>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setReturning({ person: group, rows: group.rows })}
                >
                  استلام الكل
                </Button>
              </div>

              <Table
                stackOnMobile
                rows={group.rows}
                rowKey={(row) => `${row.issueId}-${row.itemId}`}
                columns={[
                  { key: 'itemName', label: 'الصنف', mobile: 'الصنف' },
                  {
                    key: 'remaining',
                    label: 'المتبقي',
                    mobile: 'المتبقي',
                    align: 'center',
                    render: (row) => <span dir="ltr">{qtyWithUnit(row.remaining, row.unit)}</span>,
                  },
                  {
                    key: 'issuedAt',
                    label: 'اتسلّم',
                    mobile: 'اتسلّم',
                    render: (row) => formatDate(row.issuedAt, { withDay: false }),
                  },
                  {
                    key: 'expectedReturnDate',
                    label: 'الرجوع المتوقع',
                    mobile: 'الرجوع المتوقع',
                    render: (row) =>
                      row.expectedReturnDate
                        ? formatDate(row.expectedReturnDate, { withDay: false })
                        : '—',
                  },
                  {
                    key: 'daysOut',
                    label: 'منذ',
                    mobile: 'منذ',
                    align: 'center',
                    render: (row) => <span dir="ltr">{row.daysOut} يوم</span>,
                  },
                  {
                    key: 'status',
                    label: 'الحالة',
                    mobile: 'الحالة',
                    sortable: false,
                    render: (row) =>
                      row.isOverdue ? <Badge kind="gold">متأخر</Badge> : <Badge kind="green">معاه</Badge>,
                  },
                  {
                    key: 'actions',
                    label: '',
                    sortable: false,
                    render: (row) => (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setReturning({ person: group, rows: [row] })}
                      >
                        استلام
                      </Button>
                    ),
                  },
                ]}
              />
            </section>
          ))}
        </div>
      )}

      {returning && (
        <ReturnDialog
          person={returning.person}
          targets={returning.rows}
          onClose={() => setReturning(null)}
          onSaved={() => {
            outstanding.refetch()
            items.refetch()
          }}
        />
      )}
    </div>
  )
}

/**
 * Receive (some of) what a servant still holds. The outstanding rows do not
 * carry the issue line id, so the dialog reads the affected issues to map
 * (issue, item) -> line before posting the return.
 */
function ReturnDialog({ person, targets, onClose, onSaved }) {
  const toast = useToast()
  const { pending, returnLines } = useInvIssueActions()
  const issueIds = [...new Set(targets.map((row) => row.issueId))]
  const details = useQuery(
    () => Promise.all(issueIds.map((issueId) => InvIssueAPI.get(issueId))),
    [issueIds.join(',')],
  )

  const entries = useMemo(() => {
    if (!details.data) return []
    const out = []
    for (const target of targets) {
      const issue = details.data.find((row) => row.id === target.issueId)
      const line = issue?.lines.find((row) => row.itemId === target.itemId)
      if (!line) continue
      out.push({
        key: `${target.issueId}-${target.itemId}`,
        issueId: target.issueId,
        issueLineId: line.lineId,
        itemName: target.itemName,
        unit: target.unit,
        remaining: target.remaining,
      })
    }
    return out
  }, [details.data, targets])

  const [values, setValues] = useState({})

  // الديفولت: راجع = المتبقي بالكامل، ضايع/اتستهلك = صفر.
  const valueOf = (entry) =>
    values[entry.key] || { returned: entry.remaining, lost: 0, note: '' }

  const setValue = (entry, patch) =>
    setValues((current) => ({
      ...current,
      [entry.key]: { ...valueOf(entry), ...patch },
    }))

  const submit = async () => {
    const lines = []
    for (const entry of entries) {
      const value = valueOf(entry)
      const returned = Number(value.returned) || 0
      const lost = Number(value.lost) || 0
      if (returned + lost === 0) continue
      if (returned < 0 || lost < 0 || returned + lost > entry.remaining) {
        return toast.error(`كمية «${entry.itemName}» أكبر من المتبقي (${entry.remaining}).`)
      }
      lines.push({
        issueId: entry.issueId,
        body: {
          issueLineId: entry.issueLineId,
          qtyReturned: returned,
          qtyLost: lost,
          note: value.note?.trim() || undefined,
        },
      })
    }

    if (!lines.length) return toast.error('حدد كمية مرجعة أو مفقودة.')

    try {
      const byIssue = new Map()
      for (const line of lines) {
        if (!byIssue.has(line.issueId)) byIssue.set(line.issueId, [])
        byIssue.get(line.issueId).push(line.body)
      }
      for (const [issueId, issueLines] of byIssue) {
        await returnLines(issueId, { lines: issueLines })
      }
      toast.success('الاستلام اتسجل')
      onSaved?.()
      onClose?.()
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <Modal
      title="استلام"
      sub={person.personName}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button variant="primary" loading={pending === 'return'} onClick={submit}>
            تسجيل الاستلام
          </Button>
        </>
      }
    >
      {details.loading && !details.data ? (
        <SkeletonRows rows={3} cols={3} />
      ) : details.error ? (
        <ErrorState error={details.error} onRetry={details.refetch} />
      ) : (
        <div className="inv-form">
          {entries.map((entry) => {
            const value = valueOf(entry)
            return (
              <div className="inv-return-line" key={entry.key}>
                <div className="inv-return-line__head">
                  <strong>{entry.itemName}</strong>
                  <span className="muted small">
                    المتبقي <span dir="ltr">{qtyWithUnit(entry.remaining, entry.unit)}</span>
                  </span>
                </div>
                <div className="inv-return-line__fields">
                  <label className="inv-return-field">
                    <span>راجع</span>
                    <Input
                      type="number"
                      min={0}
                      max={entry.remaining}
                      value={value.returned}
                      onChange={(event) => setValue(entry, { returned: event.target.value })}
                    />
                  </label>
                  <label className="inv-return-field">
                    <span>ضايع / اتستهلك</span>
                    <Input
                      type="number"
                      min={0}
                      max={entry.remaining}
                      value={value.lost}
                      onChange={(event) => setValue(entry, { lost: event.target.value })}
                    />
                  </label>
                  <label className="inv-return-field inv-return-field--wide">
                    <span>ملاحظة</span>
                    <Input
                      value={value.note}
                      onChange={(event) => setValue(entry, { note: event.target.value })}
                    />
                  </label>
                </div>
              </div>
            )
          })}
          <div className="muted small">
            مجموع الراجع والضايع لكل سطر لازم يكون أقل من أو يساوي المتبقي.
          </div>
        </div>
      )}
    </Modal>
  )
}
