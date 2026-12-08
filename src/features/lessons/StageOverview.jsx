import { useAuth } from '../../context/AuthContext'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { Table } from '../../components/ui/Table'
import { Toolbar, ToolbarSpacer } from '../../components/ui/Toolbar'
import { addDaysISO, formatDayShort, weekStartISO } from '../../lib/format'

/** «نظرة المراحل» — every class's week at a glance. */
export default function StageOverview({
  overview,
  weekStart,
  dateFrom,
  dateTo,
  onWeekChange,
  onOpenClass,
}) {
  const { classes } = useAuth()

  return (
    <div className="lessons-stack">
      <Toolbar className="lessons-toolbar">
        <span className="lessons-fixedclass">خطة كل الفصول</span>
        <ToolbarSpacer />
        <div className="lessons-weeknav">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onWeekChange(addDaysISO(weekStart, -7))}
          >
            ← السابق
          </Button>
          <span className="lessons-weeklabel" dir="ltr">
            {formatDayShort(dateFrom)} – {formatDayShort(dateTo)}
          </span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onWeekChange(addDaysISO(weekStart, 7))}
          >
            التالي →
          </Button>
          <Button variant="secondary" size="sm" onClick={() => onWeekChange(weekStartISO())}>
            الأسبوع ده
          </Button>
        </div>
      </Toolbar>

      {overview.loading && !overview.data ? (
        <SkeletonRows rows={6} cols={3} />
      ) : overview.error ? (
        <ErrorState error={overview.error} onRetry={overview.refetch} />
      ) : (overview.data || []).length === 0 ? (
        <EmptyState
          icon="calendar"
          title="مفيش فصول"
          message="مفيش فصول في نطاقك لعرض خطتها."
        />
      ) : (
        <Table
          stackOnMobile
          rows={overview.data}
          rowKey={(row) => row.classId}
          columns={[
            {
              key: 'className',
              label: 'الفصل',
              mobile: 'الفصل',
              render: (row) => (
                <button
                  type="button"
                  className="btn-link"
                  onClick={() => onOpenClass(row.classId)}
                >
                  {row.className || 'فصل'}
                </button>
              ),
            },
            {
              key: 'segments',
              label: 'عدد الفقرات',
              mobile: 'عدد الفقرات',
              align: 'center',
              sortValue: (row) => row.segments,
              render: (row) => <span dir="ltr">{row.segments}</span>,
            },
            {
              key: 'withoutServants',
              label: 'من غير خدام',
              mobile: 'من غير خدام',
              align: 'center',
              sortValue: (row) => row.withoutServants,
              render: (row) =>
                row.withoutServants > 0 ? (
                  <Badge kind="gold">{row.withoutServants}</Badge>
                ) : (
                  <Badge kind="green">كله متغطي</Badge>
                ),
            },
            {
              key: 'open',
              label: '',
              sortable: false,
              render: (row) => (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onOpenClass(row.classId)}
                >
                  افتح الخطة
                </Button>
              ),
            },
          ]}
        />
      )}

      {classes.length > 0 && (
        <p className="lessons-hint">
          اضغط على اسم الفصل تشوف خطته في نفس الأسبوع.
        </p>
      )}
    </div>
  )
}
