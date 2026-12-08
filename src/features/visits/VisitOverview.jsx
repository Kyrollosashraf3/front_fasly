import { useMemo, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { ClassFilter } from '../../components/ui/ClassFilter'
import { SearchInput, Select } from '../../components/ui/Field'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { Table } from '../../components/ui/Table'
import { Tabs, Toolbar, ToolbarSpacer } from '../../components/ui/Toolbar'
import { formatDate } from '../../lib/format'
import { normalizeSearch } from '../../lib/search'
import RecordVisitDialog from './RecordVisitDialog'
import { useVisitOverview } from './useVisits'

const STATUS = {
  regular: { kind: 'green', label: 'مواظب' },
  overdue: { kind: 'gold', label: 'متأخر' },
  never: { kind: 'neutral', label: 'لم يعترف' },
}

const THRESHOLDS = [30, 45, 60, 90]

/** «المواظبة» — who is regular, who is late, who never came. */
export default function VisitOverview() {
  const { can, classes } = useAuth()
  const canRecord = can.recordVisits()

  const [status, setStatus] = useState('all')
  const [classId, setClassId] = useState('')
  const [search, setSearch] = useState('')
  const [days, setDays] = useState(60)
  const [recording, setRecording] = useState(null)

  const overview = useVisitOverview({ classId, days })
  const rows = useMemo(() => overview.data || [], [overview.data])

  const counts = useMemo(() => {
    const out = { all: rows.length, regular: 0, overdue: 0, never: 0 }
    for (const row of rows) out[row.status] = (out[row.status] || 0) + 1
    return out
  }, [rows])

  const filtered = useMemo(() => {
    const query = normalizeSearch(search)
    return rows.filter((row) => {
      if (status !== 'all' && row.status !== status) return false
      if (query && !normalizeSearch(row.name).includes(query)) return false
      return true
    })
  }, [rows, status, search])

  const className = (id) =>
    classes.find((c) => String(c.id) === String(id))?.name || '—'

  return (
    <div className="visit-stack">
      <div className="visit-stats">
        {[
          { key: 'overdue', label: 'متأخر', kind: 'gold' },
          { key: 'never', label: 'لم يعترف', kind: 'neutral' },
          { key: 'regular', label: 'مواظب', kind: 'green' },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            className={`visit-stat${status === item.key ? ' is-active' : ''}`}
            onClick={() => setStatus(status === item.key ? 'all' : item.key)}
          >
            <span className="visit-stat__value" dir="ltr">
              {counts[item.key] || 0}
            </span>
            <span className="visit-stat__label">{item.label}</span>
          </button>
        ))}
      </div>

      <Toolbar>
        <Tabs
          value={status}
          onChange={setStatus}
          options={[
            { value: 'all', label: 'الكل', count: counts.all },
            { value: 'regular', label: 'مواظب', count: counts.regular },
            { value: 'overdue', label: 'متأخر', count: counts.overdue },
            { value: 'never', label: 'لم يعترف', count: counts.never },
          ]}
        />
        {classes.length > 1 && (
          <ClassFilter
            value={classId}
            onChange={setClassId}
            classes={classes}
            allLabel="كل الفصول"
          />
        )}
        <SearchInput value={search} onChange={setSearch} placeholder="ابحث بالاسم..." />
        <ToolbarSpacer />
        <Select
          value={days}
          onChange={(event) => setDays(Number(event.target.value))}
          className="select--plain"
          aria-label="عتبة التأخر"
        >
          {THRESHOLDS.map((value) => (
            <option key={value} value={value}>
              متأخر بعد {value} يوم
            </option>
          ))}
        </Select>
      </Toolbar>

      {overview.loading && !overview.data ? (
        <SkeletonRows rows={6} cols={5} />
      ) : overview.error ? (
        <ErrorState error={overview.error} onRetry={overview.refetch} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="chart"
          title="مفيش نتائج"
          message="مفيش حد مطابق للفلتر الحالي. جرّب تغيّر الحالة أو تمسح البحث."
          inline
        />
      ) : (
        <Table
          stackOnMobile
          rows={filtered}
          rowKey={(row) => row.personId}
          columns={[
            {
              key: 'name',
              label: 'الاسم',
              mobile: 'الاسم',
              render: (row) => (
                <div className="visit-person">
                  <span className="visit-person__name">{row.name}</span>
                  {row.hasUpcomingRequest && (
                    <span className="visit-person__flag" title="عنده حجز جاي">
                      📅
                    </span>
                  )}
                </div>
              ),
            },
            {
              key: 'classId',
              label: 'الفصل',
              mobile: 'الفصل',
              render: (row) => className(row.classId),
              sortValue: (row) => className(row.classId),
            },
            {
              key: 'lastVisitDate',
              label: 'آخر اعتراف',
              mobile: 'آخر اعتراف',
              render: (row) =>
                row.lastVisitDate ? (
                  <span>
                    {formatDate(row.lastVisitDate, { withDay: false })}
                    {row.lastFatherName && (
                      <span className="muted small"> · {row.lastFatherName}</span>
                    )}
                  </span>
                ) : (
                  '—'
                ),
            },
            {
              key: 'daysSinceLast',
              label: 'منذ',
              mobile: 'منذ',
              align: 'center',
              render: (row) =>
                row.daysSinceLast == null ? (
                  '—'
                ) : (
                  <span dir="ltr">{row.daysSinceLast} يوم</span>
                ),
            },
            {
              key: 'nextVisitDate',
              label: 'الميعاد الجاي',
              mobile: 'الميعاد الجاي',
              render: (row) =>
                row.nextVisitDate ? formatDate(row.nextVisitDate, { withDay: false }) : '—',
            },
            {
              key: 'status',
              label: 'الحالة',
              mobile: 'الحالة',
              render: (row) => {
                const chip = STATUS[row.status] || STATUS.never
                return <Badge kind={chip.kind}>{chip.label}</Badge>
              },
            },
            ...(canRecord
              ? [
                  {
                    key: 'actions',
                    label: '',
                    sortable: false,
                    render: (row) => (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          setRecording({ personId: row.personId, personName: row.name })
                        }
                      >
                        سجّل اعتراف
                      </Button>
                    ),
                  },
                ]
              : []),
          ]}
        />
      )}

      {recording && (
        <RecordVisitDialog
          preset={recording}
          onClose={() => setRecording(null)}
          onSaved={overview.refetch}
        />
      )}
    </div>
  )
}
