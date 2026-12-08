import { useEffect, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { usePageTitle } from '../../context/TitleContext'
import { PageHead } from '../../components/ui/PageHead'
import { Tabs } from '../../components/ui/Toolbar'
import { addDaysISO, weekStartISO } from '../../lib/format'
import ClassPlan from './ClassPlan'
import LessonLibrary from './LessonLibrary'
import MyMissions from './MyMissions'
import StageOverview from './StageOverview'
import { usePlan, usePlanOverview } from './useLessons'
import './lessons.css'

/**
 * LessonsPage — one route, tabs filtered by capability.
 *
 * The default follows the role: an amin opens his class plan, the stage amin
 * lands on the class plan too, the platform owner starts on the stages
 * overview, and a plain servant only ever sees his own missions.
 */
export default function LessonsPage() {
  usePageTitle('الفقرات')
  const { can, currentRole, classes, currentClass } = useAuth()

  const [tab, setTab] = useState(() => {
    if (can.seePlan()) return currentRole === 'super_admin' ? 'overview' : 'plan'
    if (can.seeLessons()) return 'library'
    return 'mine'
  })
  const [weekStart, setWeekStart] = useState(() => weekStartISO())
  const [classId, setClassId] = useState(() =>
    currentClass ? String(currentClass) : '',
  )

  useEffect(() => {
    if (classId || classes.length === 0) return
    setClassId(String(classes[0].id))
  }, [classes, classId])

  const dateFrom = weekStart
  const dateTo = addDaysISO(weekStart, 6)
  const plan = usePlan(classId, dateFrom, dateTo)
  const overview = usePlanOverview(dateFrom, dateTo)

  const refreshAll = () => {
    plan.refetch()
    overview.refetch()
  }

  const options = [
    can.seePlan() && { value: 'plan', label: 'خطة الفصل' },
    can.seeLessons() && { value: 'library', label: 'الفقرات' },
    can.seeLessons() && { value: 'overview', label: 'نظرة المراحل' },
    can.seeMyMissions() && { value: 'mine', label: 'مهامي' },
  ].filter(Boolean)

  return (
    <>
      <PageHead
        title="الفقرات"
        sub="خطة الفصل الأسبوعية، مكتبة الفقرات، ومهامك."
      />

      <Tabs value={tab} onChange={setTab} options={options} />

      <div className="lessons-body">
        {tab === 'plan' && (
          <ClassPlan
            classId={classId}
            onClassChange={setClassId}
            weekStart={weekStart}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onWeekChange={setWeekStart}
            plan={plan}
            onChanged={refreshAll}
          />
        )}
        {tab === 'library' && <LessonLibrary />}
        {tab === 'overview' && (
          <StageOverview
            overview={overview}
            weekStart={weekStart}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onWeekChange={setWeekStart}
            onOpenClass={(id) => {
              setClassId(String(id))
              setTab('plan')
            }}
          />
        )}
        {tab === 'mine' && <MyMissions />}
      </div>
    </>
  )
}
