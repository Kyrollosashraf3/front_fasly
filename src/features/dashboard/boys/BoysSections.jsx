import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useToast } from '../../../context/ToastContext'
import { Badge } from '../../../components/ui/Badge'
import { Button } from '../../../components/ui/Button'
import { Tabs } from '../../../components/ui/Toolbar'
import { DashboardAPI } from '../../../lib/endpoints'
import { formatShort } from '../../../lib/format'
import {
  ClassGroups,
  CompetitionDialog,
  DashSection,
  FollowedBadge,
  LateBadge,
  NField,
  StreakRangeField,
  TodoBadge,
  TrendChart,
  shortDate,
} from '../parts'

/** Everything below the KPI row on the boys dashboard, one section per channel. */
export function BoysSections({
  view,
  data,
  byClass,
  cover,
  late,
  coverGroups,
  coverTab,
  setCoverTab,
  trendN,
  setTrendN,
  streakN,
  setStreakN,
  streakMode,
  setStreakMode,
  streakFrom,
  setStreakFrom,
  streakTo,
  setStreakTo,
  hasRange,
  absentN,
  setAbsentN,
  openBoy,
  classLabel,
  canManageTasks = false,
}) {
  const navigate = useNavigate()
  const toast = useToast()
  const [competition, setCompetition] = useState(null)

  const streakWindow = data.streak_window || {}
  const counted = Object.entries(streakWindow.by_class || {}).filter(([, n]) => n > 0)
  const fridays =
    counted.length === 1
      ? `${counted[0][1]} جمعة`
      : counted.map(([c, n]) => `${classLabel(Number(c))}: ${n}`).join(' · ')

  const singleClassId = data.scope.classes?.length === 1 ? data.scope.classes[0] : null
  const streakRows = singleClassId ? data.streaks?.[singleClassId] || [] : []
  const canCreateStreak =
    canManageTasks && singleClassId && streakRows.length > 0

  const openStreakCompetition = () => {
    if (!canCreateStreak) return
    const cid = Number(singleClassId)
    const rows = data.streaks?.[cid] || []
    const options = data.streak_options || []
    let from = ''
    let to = ''
    if (hasRange) {
      from = streakFrom
      to = streakTo
    } else {
      const n = Math.max(1, Number(streakWindow.by_class?.[cid] ?? streakN))
      to = options[0] || data.last_friday?.date || ''
      from = options[Math.min(n, options.length) - 1] || to
    }
    const className = data.scope.class_labels?.[cid] ?? classLabel(cid)
    const dates = from && to ? ` من ${shortDate(from)} الي ${shortDate(to)}` : ''
    setCompetition({
      classId: cid,
      boyIds: rows.map((r) => r.boy_id ?? r.assignmentId).filter(Boolean),
      name: `مواظبة ${className}${dates}`,
      actionDate: to || null,
      note: from && to ? `الفترة: من ${shortDate(from)} إلى ${shortDate(to)}` : '',
    })
  }

  const createCompetition = async (name, value) => {
    if (!competition) return
    try {
      const res = await DashboardAPI.createCompetition({
        kind: 'streak',
        class_id: competition.classId,
        task_name: name,
        value,
        boy_ids: competition.boyIds,
        ...(competition.actionDate ? { action_date: competition.actionDate } : {}),
      })
      toast.success(`تمت إضافة المسابقة وتسجيل ${res.registered} ولد.`)
      setCompetition(null)
      navigate(`/tasks/${res.task_id}`)
    } catch (err) {
      toast.error(err?.message || err)
    }
  }

  return (
    <>
      {view === 'att' && (
        <DashSection title="نسبة الحضور لكل فصل">
          {byClass.length ? (
            <div className="card class-bars">
              {byClass.map(([cid, v]) => (
                <div key={cid}>
                  <div className="class-bars__row">
                    <strong>{classLabel(Number(cid))}</strong>
                    <span>
                      {v.percent}% حضور · {v.liturgy_percent}% قداس (متوسط {v.avg_present}/{v.boys} ولد)
                    </span>
                  </div>
                  <div className="progress">
                    <div className="progress__fill" style={{ width: `${v.percent}%` }} />
                  </div>
                  <div className="progress progress--liturgy">
                    <div className="progress__fill" style={{ width: `${v.liturgy_percent}%` }} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted small">لا يوجد تسجيل بعد في الفترة المختارة.</p>
          )}
        </DashSection>
      )}

      {view === 'curve' && (
        <DashSection
          title="منحنى حضور الأولاد"
          hint="عدد الحاضرين وحضور القداس في كل جمعة (من الأقدم للأحدث)."
          control={
            <NField label="عدد الجمع" value={trendN} onChange={setTrendN} from={1} to={12} />
          }
        >
          <div className="card">
            {data.boys_trend.length ? (
              <TrendChart points={data.boys_trend} />
            ) : (
              <p className="muted small">لا توجد جمعات مسجلة بعد.</p>
            )}
          </div>
        </DashSection>
      )}

      {view === 'cover' && (
        <DashSection
          title="افتقاد الأولاد"
          hint={`الأولاد الذين تم افتقادهم خلال الفترة مقابل من لم يُفتقد بعد (من ${formatShort(data.scope.period_start)}).`}
          control={
            <Tabs
              value={coverTab}
              onChange={setCoverTab}
              options={[
                { value: 'todo', label: 'لم يُفتقدوا', count: cover?.todo_count },
                { value: 'done', label: 'افتقدوا', count: cover?.done_count },
              ]}
            />
          }
        >
          <ClassGroups
            groups={coverGroups || {}}
            singleClass={data.scope.single_class}
            emptyTitle={coverTab === 'done' ? 'لا يوجد افتقاد' : 'تم افتقاد الكل'}
            emptyMsg={
              coverTab === 'done'
                ? 'لم يتم افتقاد أي ولد خلال الفترة المختارة.'
                : 'كل الأولاد تم افتقادهم خلال الفترة.'
            }
            badge={(b) =>
              coverTab === 'done' ? <FollowedBadge count={b.count} /> : <TodoBadge />
            }
            onBoy={openBoy}
            showContact
          />
        </DashSection>
      )}

      {view === 'late' && (
        <DashSection
          title="متأخرون عن الاعتراف"
          hint={
            late?.late_count
              ? `${late.late_count} ولد لم يعترفوا من ${formatShort(data.scope.period_start)}.`
              : 'الكل اعترفوا خلال الفترة المختارة.'
          }
        >
          <ClassGroups
            groups={late?.late || {}}
            singleClass={data.scope.single_class}
            emptyTitle="لا يوجد متأخرون"
            emptyMsg="كل الأولاد اعترفوا خلال الفترة المختارة."
            badge={(b) => <LateBadge days={b.days} />}
            onBoy={openBoy}
          />
        </DashSection>
      )}

      {view === 'streak' && (
        <DashSection
          title="المواظبون على الحضور"
          hint={
            hasRange
              ? counted.length
                ? `عدد الجمع المحسوبة: ${fridays} — من ${shortDate(streakWindow.from)} إلى ${shortDate(streakWindow.to)}. الأسماء لمن حضر كل جمعة منها بدون غياب.`
                : 'لا توجد جمعة مسجلة في الفترة المختارة — جرّب فترة أخرى.'
              : `حاضرون ${streakN} جمعات متواصلة حتى آخر جمعة مسجلة (${data.last_friday.date || '—'}).`
          }
          control={
            <div className="streak-controls">
              <div className="seg-toggle" role="group" aria-label="طريقة اختيار المواظبين">
                <button
                  type="button"
                  className={streakMode === 'count' ? 'is-active' : ''}
                  aria-pressed={streakMode === 'count'}
                  onClick={() => setStreakMode('count')}
                >
                  عدد جمع
                </button>
                <button
                  type="button"
                  className={streakMode === 'range' ? 'is-active' : ''}
                  aria-pressed={streakMode === 'range'}
                  onClick={() => setStreakMode('range')}
                >
                  فترة
                </button>
              </div>
              {streakMode === 'range' ? (
                <StreakRangeField
                  options={data.streak_options || []}
                  from={streakFrom}
                  to={streakTo}
                  onFrom={setStreakFrom}
                  onTo={setStreakTo}
                />
              ) : (
                <NField label="اختر عدد" value={streakN} onChange={setStreakN} from={1} to={12} />
              )}
              {canCreateStreak && (
                <Button variant="primary" size="sm" onClick={openStreakCompetition}>
                  إنشاء مسابقة
                </Button>
              )}
            </div>
          }
        >
          <ClassGroups
            groups={data.streaks}
            singleClass={data.scope.single_class}
            emptyTitle="لا يوجد مواظبون"
            emptyMsg={
              hasRange
                ? 'لم يحضر أي ولد كل الجمع في الفترة المختارة. جرّب فترة أقصر.'
                : `لا أحد وصل ${streakN} جمعات متواصلة. جرّب رقمًا أصغر أو اختر فترة.`
            }
            onBoy={openBoy}
          />
        </DashSection>
      )}

      {view === 'absent' && (
        <DashSection
          title="غياب آخر جمعة مسجلة"
          hint={
            data.last_friday.date
              ? `${data.last_friday.date} — حاضر ${data.last_friday.present_count} • غائب ${data.last_friday.absent_count}`
              : 'لم يتم تسجيل أي حضور حتى الآن.'
          }
        >
          {data.last_friday.date ? (
            <ClassGroups
              groups={data.last_friday.by_class}
              singleClass={data.scope.single_class}
              emptyTitle="لا يوجد غياب"
              emptyMsg="الكل كان حاضرًا في آخر جمعة مسجلة."
              onBoy={openBoy}
              showContact
            />
          ) : (
            <p className="muted small">لا يوجد تسجيل بعد.</p>
          )}
        </DashSection>
      )}

      {view === 'frequent' && (
        <DashSection
          title="الغياب المتكرر"
          hint="الأولاد الذين غابوا أكثر من العدد المحدد من الجمع."
          control={
            <NField
              label="أكثر من كام جمعة غياب"
              value={absentN}
              onChange={setAbsentN}
              from={0}
              to={12}
            />
          }
        >
          <ClassGroups
            groups={data.frequent_absent}
            singleClass={data.scope.single_class}
            emptyTitle="لا يوجد غياب متكرر"
            emptyMsg={`لا أحد غاب أكثر من ${absentN} جمعات.`}
            badge={(b) => <Badge kind="red">غياب {b.absent_count}</Badge>}
            onBoy={openBoy}
            showContact
          />
        </DashSection>
      )}

      <CompetitionDialog
        open={Boolean(competition)}
        initialName={competition?.name || ''}
        count={competition?.boyIds?.length || 0}
        note={competition?.note}
        onClose={() => setCompetition(null)}
        onConfirm={createCompetition}
      />
    </>
  )
}
