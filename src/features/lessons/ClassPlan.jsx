import { useMemo, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { ClassFilter } from '../../components/ui/ClassFilter'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { Toolbar, ToolbarSpacer } from '../../components/ui/Toolbar'
import {
  addDaysISO,
  formatDate,
  formatDayShort,
  formatMinutes,
  weekStartISO,
} from '../../lib/format'
import { LessonExcelAPI } from '../../lib/endpoints'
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
 * ClassPlan — one class, one week (Saturday → Friday).
 *
 * The backend generates the constant lessons for the week, so this screen only
 * reads and edits: servants, date/duration, skip, order, one-off lessons.
 */
export default function ClassPlan({
  classId,
  onClassChange,
  weekStart,
  dateFrom,
  dateTo,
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

  const days = useMemo(() => {
    const map = new Map()
    for (const item of plan.data || []) {
      const list = map.get(item.date) || []
      list.push(item)
      map.set(item.date, list)
    }
    return [...map.entries()].sort((a, b) => String(a[0]).localeCompare(String(b[0])))
  }, [plan.data])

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
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onWeekChange(weekStartISO())}
          >
            الأسبوع ده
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
        <SkeletonRows rows={4} cols={4} />
      ) : plan.error ? (
        <ErrorState error={plan.error} onRetry={plan.refetch} />
      ) : days.length === 0 ? (
        <EmptyState
          icon="calendar"
          title="مفيش فقرات للأسبوع ده"
          message={
            writePlan
              ? 'ضيف فقرة إضافية، أو انتظر أمين المرحلة يوزّع الفقرات.'
              : 'لسه مفيش فقرات متوزعة على الفصل ده في الأسبوع ده.'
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
        days.map(([date, items]) => (
          <section className="lessons-day" key={date}>
            <h3 className="lessons-day__title">
              <span dir="ltr">{formatDate(date)}</span>
            </h3>
            <div className="lessons-cards">
              {items.map((item) => {
                const meta = KIND_META[item.kind] || KIND_META.dynamic
                return (
                  <article
                    key={item.assignId}
                    className={[
                      'lessons-card',
                      `lesson-kind-${item.kind}`,
                      item.isSkipped ? 'is-skipped' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    <div className="lessons-card__head">
                      <div className="lessons-card__main">
                        <div className="lessons-card__badges">
                          <Badge kind={meta.badge}>{meta.label}</Badge>
                          {item.isSkipped && <Badge kind="neutral">متخطاة</Badge>}
                          {item.kind === 'constant' && !item.isActive && (
                            <Badge kind="red">متوقفة</Badge>
                          )}
                        </div>
                        <div className="lessons-card__title">{item.address}</div>
                        <div className="lessons-card__sub">
                          {item.type}
                          {item.minutes ? ` · ${formatMinutes(item.minutes)}` : ''}
                        </div>
                        {item.description && (
                          <div className="lessons-card__desc">{item.description}</div>
                        )}
                      </div>
                      {writePlan && (
                        <div className="lessons-card__order">
                          <button
                            type="button"
                            aria-label="قدّم الفقرة"
                            title="قدّم"
                            disabled={pending === 'reorder'}
                            onClick={() => move(item, -1)}
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            aria-label="أخّر الفقرة"
                            title="أخّر"
                            disabled={pending === 'reorder'}
                            onClick={() => move(item, 1)}
                          >
                            ↓
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="lessons-card__servants">
                      {item.missions.length > 0 ? (
                        item.missions.map((mission) => (
                          <span className="lessons-servant" key={mission.id}>
                            {mission.teacherName || 'خادم'}
                          </span>
                        ))
                      ) : item.isSkipped ? (
                        <span className="muted small">متخطاة — مش محتاجة خادم.</span>
                      ) : (
                        <span className="lessons-warning">⚠ من غير خادم</span>
                      )}
                    </div>

                    {writePlan && (
                      <div className="lessons-card__actions">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setDialog({ type: 'servants', item })}
                        >
                          الخدام
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setDialog({ type: 'edit', item })}
                        >
                          تعديل
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={pending === 'update'}
                          onClick={
                            item.isSkipped
                              ? async () => {
                                  try {
                                    await update(item.assignId, { isSkipped: false })
                                    toast.success('رجعت الفقرة.')
                                    onChanged?.()
                                  } catch (err) {
                                    toast.error(err)
                                  }
                                }
                              : () => setDialog({ type: 'skip', item })
                          }
                        >
                          {item.isSkipped ? 'رجّعها' : 'تخطي'}
                        </Button>
                        {canDelete(item) && (
                          <Button
                            variant="secondary"
                            size="sm"
                            className="btn-text-danger"
                            onClick={() => setDialog({ type: 'delete', item })}
                          >
                            حذف
                          </Button>
                        )}
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
          </section>
        ))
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

    </div>
  )
}
