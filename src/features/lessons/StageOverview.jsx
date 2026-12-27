import { useMemo, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { ClassFilter } from '../../components/ui/ClassFilter'
import { Input } from '../../components/ui/Field'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { Table } from '../../components/ui/Table'
import { Toolbar, ToolbarSpacer } from '../../components/ui/Toolbar'
import { addDaysISO, formatDate, nextFridayISO } from '../../lib/format'
import { LessonExcelAPI } from '../../lib/endpoints'
import { ImportAssignmentsDialog } from './LessonDialogs'

/** «نظرة المراحل» — every class's week at a glance. */
export default function StageOverview({
  overview,
  dateFrom,
  onWeekChange,
  onOpenClass,
}) {
  const { classes } = useAuth()
  const toast = useToast()
  const [classId, setClassId] = useState('')
  const [importOpen, setImportOpen] = useState(false)
  const [downloading, setDownloading] = useState(false)

  const currentClassIds = useMemo(
    () => new Set((classes || []).map((row) => Number(row.id))),
    [classes],
  )
  const rows = useMemo(() => {
    const list = overview.data || []
    if (classId) return list.filter((row) => Number(row.classId) === Number(classId))
    // No class chosen: every current-year class only.
    return list.filter((row) => currentClassIds.has(Number(row.classId)))
  }, [overview.data, classId, currentClassIds])

  const downloadTemplate = async () => {
    setDownloading(true)
    try {
      await LessonExcelAPI.template()
      toast.success('نزل النموذج — املاه وارفعه في «رفع توزيعات».')
    } catch (err) {
      toast.error(err)
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div className="lessons-stack">
      <Toolbar className="lessons-toolbar">
        <ClassFilter
          value={classId}
          onChange={setClassId}
          classes={classes}
          allLabel="كل الفصول"
        />
        <ToolbarSpacer />
        <div className="lessons-weeknav">
          <Input
            type="date"
            value={dateFrom}
            onChange={(event) => event.target.value && onWeekChange(event.target.value)}
            aria-label="تاريخ الخطة"
            className="lessons-datepick"
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onWeekChange(addDaysISO(dateFrom, -1))}
          >
            ← السابق
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onWeekChange(addDaysISO(dateFrom, 1))}
          >
            التالي →
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onWeekChange(nextFridayISO())}
          >
            الجمعة الجاية
          </Button>
          <span className="lessons-weeklabel" dir="ltr">
            {formatDate(dateFrom)}
          </span>
        </div>
        <Button
          variant="secondary"
          size="sm"
          loading={downloading}
          onClick={downloadTemplate}
        >
          نموذج إكسيل
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setImportOpen(true)}>
          رفع توزيعات
        </Button>
      </Toolbar>

      {overview.loading && !overview.data ? (
        <SkeletonRows rows={6} cols={3} />
      ) : overview.error ? (
        <ErrorState error={overview.error} onRetry={overview.refetch} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon="calendar"
          title="مفيش فصول"
          message="مفيش فصول في نطاقك لعرض خطتها."
        />
      ) : (
        <Table
          stackOnMobile
          rows={rows}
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
          اضغط على اسم الفصل تشوف خطته في نفس اليوم.
        </p>
      )}

      {importOpen && (
        <ImportAssignmentsDialog
          onClose={() => setImportOpen(false)}
          onSaved={() => {
            overview.refetch()
          }}
        />
      )}
    </div>
  )
}
