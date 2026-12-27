import { useMemo, useState } from 'react'
import { useAuth } from '../../../context/AuthContext'
import { useQuery } from '../../../hooks'
import { DashboardAPI } from '../../../lib/endpoints'
import { classesForStage } from '../../../lib/stages'
import { useBoyDrawer } from '../parts'

/** State + query for «أداء الأولاد». */
export function useBoysDashboard() {
  const { classes, canPickClass } = useAuth()

  const [section, setSection] = useState('att')
  const [classId, setClassId] = useState('')
  const [stage, setStage] = useState('')
  const [dateMode, setDateMode] = useState('last_friday')
  const [myGroup, setMyGroup] = useState(false)
  const [gender, setGender] = useState('')
  const [streakN, setStreakN] = useState(4)
  // Either a trailing count of Fridays («عدد جمع») or an explicit from/to range.
  const [streakMode, setStreakModeState] = useState('count')
  const [streakFrom, setStreakFromState] = useState('')
  const [streakTo, setStreakToState] = useState('')
  const [absentN, setAbsentN] = useState(4)
  const [trendN, setTrendN] = useState(8)
  const [coverTab, setCoverTab] = useState('todo')
  const [boy, openBoy, closeBoy] = useBoyDrawer()

  /** The range is one pair: an empty end takes the other's date, so a half-set
   *  range is impossible and clearing either end drops back to the trailing
   *  streak («عدد الجمع المتواصلة»). */
  const setStreakFrom = (value) => {
    setStreakFromState(value)
    setStreakToState(!value || value > streakTo ? value : streakTo || value)
  }
  const setStreakTo = (value) => {
    setStreakToState(value)
    setStreakFromState(!value || value < streakFrom ? value : streakFrom || value)
  }

  const hasRange = streakMode === 'range' && Boolean(streakFrom && streakTo)

  // The stage lines (حضانة … اخري) narrow the class menu itself and, with no
  // specific class picked, scope the whole page to that stage's classes.
  const visibleClasses = useMemo(() => classesForStage(classes, stage), [classes, stage])
  const stageIds = stage ? visibleClasses.map((c) => c.id).join(',') : ''
  const pickStage = (next) => {
    setStage(next)
    setClassId('')
  }

  const { data, loading, error, refetch } = useQuery(
    () =>
      DashboardAPI.summary({
        ...(classId ? { class_id: classId } : stageIds ? { class_ids: stageIds } : {}),
        date_mode: dateMode,
        streak_n: streakN,
        absent_n: absentN,
        trend_n: trendN,
        ...(hasRange ? { streak_from: streakFrom, streak_to: streakTo } : {}),
        ...(myGroup ? { my_group: true } : {}),
        ...(gender ? { gender } : {}),
      }),
    [
      classId,
      stageIds,
      dateMode,
      streakN,
      streakFrom,
      streakTo,
      absentN,
      trendN,
      myGroup,
      gender,
      hasRange,
    ],
  )

  /** Switching to the range mode presets the latest `streakN` Fridays so the
   *  list does not collapse back to the trailing count while the range is empty. */
  const setStreakMode = (mode) => {
    setStreakModeState(mode)
    if (mode === 'count') {
      setStreakFromState('')
      setStreakToState('')
      return
    }
    if (streakFrom && streakTo) return
    const options = data?.streak_options || []
    if (!options.length) return
    const from = options[Math.min(Math.max(1, streakN), options.length) - 1]
    setStreakFromState(from)
    setStreakToState(options[0])
  }

  const d = data
  const a = d?.attendance
  const showAll = canPickClass

  const byClass = (a?.by_class ? Object.entries(a.by_class) : [])
    .filter(([, v]) => v.total > 0)
    .sort((x, y) => y[1].percent - x[1].percent)

  const cover = d?.follow?.boys
  const late = d?.confession?.boys
  const coverGroups = coverTab === 'done' ? cover?.done : cover?.todo

  return {
    section,
    setSection,
    classes,
    classId,
    setClassId,
    stage,
    pickStage,
    visibleClasses,
    dateMode,
    setDateMode,
    myGroup,
    setMyGroup,
    gender,
    setGender,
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
    trendN,
    setTrendN,
    coverTab,
    setCoverTab,
    boy,
    openBoy,
    closeBoy,
    showAll,
    data: d,
    attendance: a,
    loading,
    error,
    refetch,
    byClass,
    cover,
    late,
    coverGroups,
  }
}
