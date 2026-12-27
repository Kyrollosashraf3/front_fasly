import { useMemo, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useDebounced } from '../../hooks'
import { Badge } from '../../components/ui/Badge'
import { ClassFilter } from '../../components/ui/ClassFilter'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Field'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { Table } from '../../components/ui/Table'
import { Tabs, Toolbar, ToolbarSpacer } from '../../components/ui/Toolbar'
import { formatMinutes, weekdayName } from '../../lib/format'
import LessonDetails from './LessonDetails'
import LessonForm from './LessonForm'
import { useLessons } from './useLessons'

const KIND_META = {
  constant: { label: 'ثابتة', badge: 'gold' },
  dynamic: { label: 'متحركة', badge: 'navy' },
  once: { label: 'مرة واحدة', badge: 'blue' },
}

const KIND_TABS = [
  { value: '', label: 'الكل' },
  { value: 'constant', label: 'ثابتة' },
  { value: 'dynamic', label: 'متحركة' },
  { value: 'once', label: 'مرة واحدة' },
]

/** «الفقرات» — the church's lesson library. */
export default function LessonLibrary() {
  const { can, classes } = useAuth()
  const writeLessons = can.writeLessons()

  const [kind, setKind] = useState('')
  const [classId, setClassId] = useState('')
  const [search, setSearch] = useState('')
  const query = useDebounced(search)
  const lessons = useLessons({ kind, q: query, classId })
  const currentClassIds = useMemo(
    () => new Set((classes || []).map((row) => Number(row.id))),
    [classes],
  )
  const rows = useMemo(() => {
    const list = lessons.data || []
    if (classId) return list
    // No class chosen: keep only lessons assigned to a current-year class.
    return list.filter((lesson) =>
      (lesson.assignments || []).some((item) => currentClassIds.has(Number(item.classId))),
    )
  }, [lessons.data, classId, currentClassIds])

  const [details, setDetails] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)

  return (
    <div className="lessons-stack">
      <Toolbar className="lessons-toolbar">
        {classes.length > 0 && (
          <ClassFilter
            value={classId}
            onChange={setClassId}
            classes={classes}
            allLabel="كل الفصول"
          />
        )}
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="ابحث بالعنوان أو النوع..."
        />
        <ToolbarSpacer />
        {writeLessons && (
          <Button
            variant="primary"
            icon="＋"
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
          >
            فقرة جديدة
          </Button>
        )}
      </Toolbar>

      <Tabs value={kind} onChange={setKind} options={KIND_TABS} />

      {lessons.loading && !lessons.data ? (
        <SkeletonRows rows={6} cols={5} />
      ) : lessons.error ? (
        <ErrorState error={lessons.error} onRetry={lessons.refetch} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon="inbox"
          title="مفيش فقرات"
          message={
            writeLessons
              ? 'ابدأ بإضافة أول فقرة في مكتبة الكنيسة.'
              : 'لسه مفيش فقرات متسجلة في المكتبة.'
          }
          action={
            writeLessons ? (
              <Button
                variant="primary"
                icon="＋"
                onClick={() => {
                  setEditing(null)
                  setFormOpen(true)
                }}
              >
                فقرة جديدة
              </Button>
            ) : null
          }
        />
      ) : (
        <Table
          stackOnMobile
          rows={rows}
          rowKey={(row) => row.id}
          columns={[
            {
              key: 'address',
              label: 'العنوان',
              mobile: 'العنوان',
              render: (row) => (
                <button
                  type="button"
                  className="btn-link lessons-titlebtn"
                  onClick={() => setDetails(row)}
                >
                  {row.address}
                </button>
              ),
            },
            {
              key: 'type',
              label: 'الصنف',
              mobile: 'الصنف',
              render: (row) => row.type || '—',
            },
            {
              key: 'kind',
              label: 'النوع',
              mobile: 'النوع',
              sortable: false,
              render: (row) => {
                const meta = KIND_META[row.kind] || KIND_META.dynamic
                return <Badge kind={meta.badge}>{meta.label}</Badge>
              },
            },
            {
              key: 'minutes',
              label: 'المدة المقترحة',
              mobile: 'المدة المقترحة',
              align: 'center',
              sortValue: (row) => row.minutes ?? 0,
              render: (row) => formatMinutes(row.minutes),
            },
            {
              key: 'assignments',
              label: 'التوزيعات',
              mobile: 'التوزيعات',
              align: 'center',
              sortValue: (row) => row.assignments.length,
              render: (row) =>
                row.kind === 'constant' ? (
                  <span className="muted">تلقائي</span>
                ) : (
                  <span dir="ltr">{row.assignments.length}</span>
                ),
            },
            {
              key: 'weekday',
              label: 'اليوم',
              mobile: 'اليوم',
              sortable: false,
              render: (row) =>
                row.kind === 'constant' ? weekdayName(row.weekday) : '—',
            },
            {
              key: 'state',
              label: 'الحالة',
              mobile: 'الحالة',
              sortable: false,
              render: (row) =>
                row.isActive ? (
                  <Badge kind="green">شغالة</Badge>
                ) : (
                  <Badge kind="red">متوقفة</Badge>
                ),
            },
            {
              key: 'open',
              label: '',
              sortable: false,
              render: (row) => (
                <Button variant="secondary" size="sm" onClick={() => setDetails(row)}>
                  تفاصيل
                </Button>
              ),
            },
          ]}
        />
      )}

      {details && (
        <LessonDetails
          key={details.id}
          lesson={details}
          onClose={() => setDetails(null)}
          onSaved={lessons.refetch}
          onEdit={(lesson) => {
            setDetails(null)
            setEditing(lesson)
            setFormOpen(true)
          }}
        />
      )}

      {formOpen && (
        <LessonForm
          key={editing?.id || 'new'}
          lesson={editing}
          onClose={() => {
            setFormOpen(false)
            setEditing(null)
          }}
          onSaved={lessons.refetch}
        />
      )}
    </div>
  )
}
