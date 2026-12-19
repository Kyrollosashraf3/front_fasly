import { useMemo, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { Badge } from '../../components/ui/Badge'
import { Button, IconButton } from '../../components/ui/Button'
import { ClassFilter } from '../../components/ui/ClassFilter'
import { Input } from '../../components/ui/Field'
import { Icon } from '../../components/ui/Icon'
import { Modal } from '../../components/ui/Modal'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { Table } from '../../components/ui/Table'
import { Toolbar, ToolbarSpacer } from '../../components/ui/Toolbar'
import {
  addDaysISO,
  formatDate,
  formatMinutes,
  nextFridayISO,
} from '../../lib/format'
import { ImageAPI, LessonExcelAPI } from '../../lib/endpoints'
import { ImagesSection } from '../images/ImagesSection'
import {
  ConfirmDialog,
  EditAssignmentDialog,
  ExtraLessonDialog,
  ImportAssignmentsDialog,
  ServantsDialog,
} from './LessonDialogs'
import { useAssignmentActions } from './useLessons'

const KIND_META = {
  constant: { label: 'ثابتة', badge: 'gold' },
  dynamic: { label: 'متحركة', badge: 'navy' },
  once: { label: 'مرة واحدة', badge: 'blue' },
}

/**
 * ClassPlan — one class, one day (the date filter opens on the next Friday).
 *
 * The backend generates the constant lessons for the day, so this screen only
 * reads and edits: servants, date/duration, skip, order, one-off lessons. The
 * day's rows are a table, not cards.
 */
export default function ClassPlan({
  classId,
  onClassChange,
  dateFrom,
  onWeekChange,
  plan,
  onChanged,
}) {
  const { can, classes, classLabel } = useAuth()
  const toast = useToast()
  const writePlan = can.writePlan()
  const { pending, update, remove, reorder } = useAssignmentActions()
  const [dialog, setDialog] = useState(null)
  const [downloading, setDownloading] = useState(false)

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

  // Rows stay grouped by day: the filter is one day, but a wider range the
  // backend may return still lists in order.
  const days = useMemo(() => {
    const map = new Map()
    for (const item of plan.data || []) {
      const list = map.get(item.date) || []
      list.push(item)
      map.set(item.date, list)
    }
    return [...map.entries()].sort((a, b) => String(a[0]).localeCompare(String(b[0])))
  }, [plan.data])

  const rows = useMemo(
    () =>
      days.flatMap(([, items]) =>
        items.map((item, index) => ({ ...item, position: index + 1 })),
      ),
    [days],
  )

  const move = async (item, direction) => {
    const list = (days.find(([date]) => date === item.date)?.[1] || []).map(
      (row) => row.assignId,
    )
    const index = list.indexOf(item.assignId)
    const target = index + direction
    if (target < 0 || target >= list.length) return
    const next = [...list]
    ;[next[index], next[target]] = [next[target], next[index]]
    try {
      await reorder({ classId, date: item.date, orderedIds: next })
      toast.success('اتغيّر الترتيب.')
      onChanged?.()
    } catch (err) {
      toast.error(err)
    }
  }

  const toggleSkip = async (item) => {
    try {
      await update(item.assignId, { isSkipped: !item.isSkipped })
      toast.success(item.isSkipped ? 'رجعت الفقرة.' : 'اتخطّت الفقرة.')
      onChanged?.()
    } catch (err) {
      toast.error(err)
    }
  }

  const deleteOne = async (item, force = false) => {
    try {
      await remove(item.assignId, force)
      toast.success('اتحذف التوزيع.')
      onChanged?.()
      return true
    } catch (err) {
      if (err?.status === 409 && !force) {
        toast.error('التوزيع عليه خدام — تقدر تحذفه معاهم.')
        setDialog({ type: 'delete-force', item })
      } else {
        toast.error(err)
      }
      return false
    }
  }

  const canDelete = (item) =>
    item.kind !== 'constant' && (item.kind === 'once' || can.writeLessons())

  return (
    <div className="lessons-stack">
      <Toolbar className="lessons-toolbar">
        {classes.length > 1 ? (
          <ClassFilter value={classId} onChange={onClassChange} classes={classes} />
        ) : (
          <span className="lessons-fixedclass">{classLabel(classId)}</span>
        )}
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
        </div>
        {writePlan && (
          <>
            <Button
              variant="secondary"
              size="sm"
              loading={downloading}
              onClick={downloadTemplate}
            >
              نموذج إكسيل
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setDialog({ type: 'import' })}
            >
              رفع توزيعات
            </Button>
          </>
        )}
        {writePlan && (
          <Button
            variant="primary"
            icon="＋"
            onClick={() => setDialog({ type: 'extra' })}
          >
            فقرة إضافية
          </Button>
        )}
      </Toolbar>

      {plan.loading && !plan.data ? (
        <SkeletonRows rows={6} cols={5} />
      ) : plan.error ? (
        <ErrorState error={plan.error} onRetry={plan.refetch} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon="calendar"
          title="مفيش فقرات لليوم ده"
          message={
            writePlan
              ? 'ضيف فقرة إضافية، أو غيّر اليوم، أو انتظر أمين المرحلة يوزّع الفقرات.'
              : 'لسه مفيش فقرات متوزعة على الفصل ده في اليوم ده.'
          }
          action={
            writePlan ? (
              <Button
                variant="primary"
                icon="＋"
                onClick={() => setDialog({ type: 'extra' })}
              >
                فقرة إضافية
              </Button>
            ) : null
          }
        />
      ) : (
        <>
          <p className="lessons-hint">
            خطة <span dir="ltr">{formatDate(dateFrom)}</span> —{' '}
            <span dir="ltr">{rows.length}</span> فقرة.
          </p>
          <Table
            stackOnMobile
            rows={rows}
            rowKey={(row) => row.assignId}
            columns={[
              {
                key: 'position',
                label: '#',
                mobile: '#',
                align: 'center',
                sortable: false,
                render: (row) => (
                  <span dir="ltr" className="muted">
                    {row.position}
                  </span>
                ),
              },
              {
                key: 'address',
                label: 'الفقرة',
                mobile: 'الفقرة',
                render: (row) => {
                  const meta = KIND_META[row.kind] || KIND_META.dynamic
                  return (
                    <div className="lessons-rowtitle">
                      <div className="lessons-rowtitle__main">
                        <span className={row.isSkipped ? 'is-struck' : ''}>
                          {row.address}
                        </span>
                        <Badge kind={meta.badge}>{meta.label}</Badge>
                        {row.isSkipped && <Badge kind="neutral">متخطاة</Badge>}
                        {row.kind === 'constant' && !row.isActive && (
                          <Badge kind="red">متوقفة</Badge>
                        )}
                      </div>
                      <div className="lessons-rowtitle__sub">
                        {row.type}
                        {row.description ? ` · ${row.description}` : ''}
                      </div>
                    </div>
                  )
                },
              },
              {
                key: 'minutes',
                label: 'المدة',
                mobile: 'المدة',
                align: 'center',
                sortValue: (row) => row.minutes ?? 0,
                render: (row) => formatMinutes(row.minutes),
              },
              {
                key: 'servants',
                label: 'الخدام',
                mobile: 'الخدام',
                sortable: false,
                render: (row) =>
                  row.missions.length > 0 ? (
                    <span className="lessons-servants">
                      {row.missions.map((mission) => (
                        <span className="lessons-servant" key={mission.id}>
                          {mission.teacherName || 'خادم'}
                        </span>
                      ))}
                    </span>
                  ) : row.isSkipped ? (
                    <span className="muted small">متخطاة — مش محتاجة خادم.</span>
                  ) : (
                    <span className="lessons-warning">⚠ من غير خادم</span>
                  ),
              },
              {
                key: 'files',
                label: 'الملفات',
                mobile: 'الملفات',
                sortable: false,
                render: (row) =>
                  row.files?.length ? (
                    <span className="lessons-files">
                      {row.files.map((file) => (
                        <button
                          key={file.id}
                          type="button"
                          className="lessons-filechip"
                          title={file.note || file.fileName}
                          onClick={() => ImageAPI.download(file)}
                        >
                          <Icon name="note" size={14} />
                          <span dir="ltr">{file.fileName}</span>
                        </button>
                      ))}
                    </span>
                  ) : (
                    <span className="muted small">—</span>
                  ),
              },
              ...(writePlan
                ? [
                    {
                      key: 'actions',
                      label: '',
                      sortable: false,
                      align: 'end',
                      render: (row) => (
                        <span className="lessons-rowactions">
                          <IconButton
                            icon={<Icon name="note" size={16} />}
                            label="ملفات الفقرة"
                            onClick={() => setDialog({ type: 'files', item: row })}
                          />
                          <IconButton
                            icon={<Icon name="servant" size={16} />}
                            label="الخدام"
                            onClick={() => setDialog({ type: 'servants', item: row })}
                          />
                          <IconButton
                            icon={<Icon name="edit" size={16} />}
                            label="تعديل"
                            onClick={() => setDialog({ type: 'edit', item: row })}
                          />
                          <IconButton
                            icon={
                              <Icon
                                name={row.isSkipped ? 'refresh' : 'close'}
                                size={16}
                              />
                            }
                            label={row.isSkipped ? 'رجّعها' : 'تخطي'}
                            disabled={pending === 'update'}
                            onClick={() =>
                              row.isSkipped
                                ? toggleSkip(row)
                                : setDialog({ type: 'skip', item: row })
                            }
                          />
                          {canDelete(row) && (
                            <IconButton
                              danger
                              icon={<Icon name="trash" size={16} />}
                              label="حذف"
                              onClick={() => setDialog({ type: 'delete', item: row })}
                            />
                          )}
                          <IconButton
                            icon={<span className="lessons-arrow">↑</span>}
                            label="قدّم"
                            disabled={pending === 'reorder' || row.position === 1}
                            onClick={() => move(row, -1)}
                          />
                          <IconButton
                            icon={<span className="lessons-arrow">↓</span>}
                            label="أخّر"
                            disabled={
                              pending === 'reorder' ||
                              row.position ===
                                (days.find(([date]) => date === row.date)?.[1] || [])
                                  .length
                            }
                            onClick={() => move(row, 1)}
                          />
                        </span>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        </>
      )}

      {dialog?.type === 'servants' && (
        <ServantsDialog
          assignId={dialog.item.assignId}
          classId={classId}
          missions={dialog.item.missions}
          onClose={() => setDialog(null)}
          onSaved={onChanged}
        />
      )}
      {dialog?.type === 'edit' && (
        <EditAssignmentDialog
          assignId={dialog.item.assignId}
          date={dialog.item.date}
          minutes={dialog.item.minutes}
          onClose={() => setDialog(null)}
          onSaved={onChanged}
        />
      )}
      {dialog?.type === 'skip' && (
        <ConfirmDialog
          title="تخطي الفقرة؟"
          message={`«${dialog.item.address}» مش هتتشال من الخطة، بس مش هتظهر كفقرة أساسية.`}
          confirmLabel="تخطي"
          danger={false}
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            try {
              await update(dialog.item.assignId, { isSkipped: true })
              toast.success('اتخطّت الفقرة.')
              onChanged?.()
              return true
            } catch (err) {
              toast.error(err)
              return false
            }
          }}
        />
      )}
      {dialog?.type === 'delete' && (
        <ConfirmDialog
          title="حذف التوزيع؟"
          message={`هتتشال فقرة «${dialog.item.address}» من خطة الفصل.`}
          confirmLabel="احذف"
          onClose={() => setDialog(null)}
          onConfirm={() => deleteOne(dialog.item)}
        />
      )}
      {dialog?.type === 'delete-force' && (
        <ConfirmDialog
          title="احذف مع الخدام؟"
          message="التوزيع عليه خدام. لو حذفته، مهامهم عليه هتتشال كمان."
          confirmLabel="احذف مع الخدام"
          onClose={() => setDialog(null)}
          onConfirm={() => deleteOne(dialog.item, true)}
        />
      )}
      {dialog?.type === 'import' && (
        <ImportAssignmentsDialog
          onClose={() => setDialog(null)}
          onSaved={onChanged}
        />
      )}
      {dialog?.type === 'extra' && (
        <ExtraLessonDialog
          classes={classes}
          defaultClassId={classId}
          onClose={() => setDialog(null)}
          onSaved={onChanged}
        />
      )}
      {dialog?.type === 'files' && (
        <Modal
          size="lg"
          title={`ملفات «${dialog.item.address}»`}
          sub={`${formatDate(dialog.item.date)} — ${dialog.item.type}`}
          onClose={() => setDialog(null)}
          footer={
            <Button variant="primary" onClick={() => setDialog(null)}>
              إغلاق
            </Button>
          }
        >
          <ImagesSection
            kind="lesson"
            targetId={dialog.item.assignId}
            accept="application/pdf,.pdf"
            canUpload={writePlan}
            canDelete={writePlan}
            addLabel="رفع PDF"
            notePlaceholder="ملاحظة للخادم (اختياري)..."
            emptyText="لسه مفيش ملفات مرفوعة للفقرة دي."
            onChanged={onChanged}
          />
        </Modal>
      )}

    </div>
  )
}
