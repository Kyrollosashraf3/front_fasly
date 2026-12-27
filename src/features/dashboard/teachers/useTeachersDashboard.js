import { useMemo, useState } from 'react'
import { useAuth } from '../../../context/AuthContext'
import { useQuery } from '../../../hooks'
import { DashboardAPI, CheckAPI, TeacherAPI } from '../../../lib/endpoints'
import { classesForStage } from '../../../lib/stages'
import { lastFridayISO, todayISO } from '../../../lib/format'

/** The metric filter of the «أداء الخدام» curve. */
export const PERF_METRICS = [
  { value: 'attend', label: 'حضور' },
  { value: 'liturgy', label: 'قداس' },
  { value: 'follow', label: 'افتقاد' },
  { value: 'prepare', label: 'تحضير' },
  { value: 'teachers_meeting', label: 'اجتماع خدام' },
  { value: 'all', label: 'الكل' },
]

const PERF_KEYS = {
  attend: 'attend',
  liturgy: 'liturgy',
  follow: 'follow',
  prepare: 'prepare',
  teachers_meeting: 'teachers_meeting',
  all: 'score',
}

const PERF_LABELS = {
  attend: 'الحضور',
  liturgy: 'القداس',
  follow: 'الافتقاد',
  prepare: 'التحضير',
  teachers_meeting: 'اجتماع الخدام',
  all: 'مجموع النقاط',
}

const byName = (a, b) =>
  String(a.teacher_name || '').localeCompare(String(b.teacher_name || ''), 'ar')

/** State, query and derived totals for «أداء الخدام». */
export function useTeachersDashboard() {
  const { classes, canPickClass } = useAuth()

  const [view, setView] = useState('perf')
  const [classId, setClassId] = useState('')
  const [stage, setStage] = useState('')
  const [dateMode, setDateMode] = useState('last_friday')
  const [topN, setTopN] = useState(5)
  const [trendN, setTrendN] = useState(8)
  const [absentMode, setAbsentMode] = useState('last_friday')

  // Filters of the performance curve: which metric, best/worst set, sort order.
  const [perfMetric, setPerfMetric] = useState('all')
  const [perfRank, setPerfRank] = useState('best')
  const [perfOrder, setPerfOrder] = useState('desc')

  // A stage narrows the class menu itself and, with no specific class picked,
  // scopes the whole page to that stage's classes.
  const visibleClasses = useMemo(() => classesForStage(classes, stage), [classes, stage])
  const stageIds = stage ? visibleClasses.map((c) => c.id).join(',') : ''
  const pickStage = (next) => {
    setStage(next)
    setClassId('')
  }

  /** One class to query, the stage's classes, or null = every class. */
  const scopedClassIds = useMemo(() => {
    if (classId) return [String(classId)]
    if (stage) return visibleClasses.map((c) => String(c.id))
    return null
  }, [classId, stage, visibleClasses])

  /** A list endpoint over the current scope: one call, or one per class. */
  const across = async (apiFn, extra = {}) => {
    if (!scopedClassIds) return apiFn({ ...extra }).catch(() => [])
    const lists = await Promise.all(
      scopedClassIds.map((id) => apiFn({ ...extra, class_id: id }).catch(() => [])),
    )
    return lists.flat()
  }

  const { data, loading, error, refetch } = useQuery(
    () =>
      DashboardAPI.summary({
        ...(classId ? { class_id: classId } : stageIds ? { class_ids: stageIds } : {}),
        date_mode: dateMode,
        top_n: topN,
        teacher_trend_n: trendN,
      }),
    [classId, stageIds, dateMode, topN, trendN],
  )

  // «خدام غابوا» has its own day: today or the most recent Friday. It is
  // independent from the period filter that drives the scores below.
  const absentDate = absentMode === 'today' ? todayISO() : lastFridayISO()
  const absentQuery = useQuery(
    async () => {
      const [checks, teachers] = await Promise.all([
        across(CheckAPI.list, { action_date: absentDate }),
        across(TeacherAPI.list),
      ])
      return { checks, teachers }
    },
    [scopedClassIds, absentDate],
  )

  const d = data
  const showAll = canPickClass

  const sum = (key) => (d?.servants || []).reduce((n, s) => n + s[key], 0)
  const totalChecks = sum('checks')
  const attendPct = totalChecks ? Math.round((sum('attend') / totalChecks) * 100) : 0
  const avg = d?.servants?.length
    ? (sum('score') / d.servants.length).toFixed(1)
    : '—'

  const late = d?.confession?.servants

  const teacherById = useMemo(
    () =>
      new Map(
        (absentQuery.data?.teachers || []).map((t) => [
          t.assignmentId ?? t.id,
          t,
        ]),
      ),
    [absentQuery.data],
  )

  /**
   * Servants absent on the chosen day.
   *
   * A check row holds TRUE or NULL only: a servant who was absent keeps no row,
   * or a row with attend = null when another tick was recorded. So absence is
   * every servant of a class whose sheet was taken that day without attend=true.
   */
  const absentServants = useMemo(() => {
    const checks = absentQuery.data?.checks || []
    const teachers = absentQuery.data?.teachers || []
    const sessionClasses = new Set(checks.map((c) => c.class_id))
    const presentIds = new Set(
      checks
        .filter((c) => c.attend === true)
        .map((c) => c.teacherAssignmentId ?? c.teacher_id)
        .filter((id) => id != null),
    )
    return teachers
      .filter((t) => {
        const id = t.assignmentId ?? t.id
        const cid = t.classId ?? t.class_id
        return sessionClasses.has(cid) && !presentIds.has(id)
      })
      .map((t) => {
        const id = t.assignmentId ?? t.id
        return {
          teacher_id: id,
          teacher_name: t.fullName ?? t.teacher_name ?? `خادم #${id}`,
          class_id: t.classId ?? t.class_id,
          phone: t.phone,
          phone_2: t.phone2 ?? t.phone_2,
        }
      })
      .sort((a, b) =>
        String(a.teacher_name).localeCompare(String(b.teacher_name), 'ar'),
      )
  }, [absentQuery.data])

  const perfKey = PERF_KEYS[perfMetric] || 'score'
  const perfLabel = PERF_LABELS[perfMetric] || 'مجموع النقاط'

  /** The whole servant list sorted by the chosen metric and order. */
  const perfAllSorted = useMemo(() => {
    const rows = [...(d?.servants || [])]
    rows.sort((a, b) => {
      const diff = Number(a[perfKey] ?? 0) - Number(b[perfKey] ?? 0)
      if (diff !== 0) return perfOrder === 'asc' ? diff : -diff
      return byName(a, b)
    })
    return rows
  }, [d, perfKey, perfOrder])

  /**
   * The points drawn on the curve: the top (best) or bottom (worst) `topN`
   * servants for the chosen metric, then shown in the requested order.
   */
  const perfServants = useMemo(() => {
    const desc = [...(d?.servants || [])].sort((a, b) => {
      const diff = Number(b[perfKey] ?? 0) - Number(a[perfKey] ?? 0)
      if (diff !== 0) return diff
      return byName(a, b)
    })
    const n = Math.max(1, Number(topN) || 5)
    const picked = perfRank === 'worst' ? desc.slice(-n) : desc.slice(0, n)
    picked.sort((a, b) => {
      const diff = Number(a[perfKey] ?? 0) - Number(b[perfKey] ?? 0)
      if (diff !== 0) return perfOrder === 'asc' ? diff : -diff
      return byName(a, b)
    })
    return picked
  }, [d, perfKey, perfRank, perfOrder, topN])

  /**
   * The servants who came (attend > 0) yet scored between 1 and 3 out of 5
   * during the period — the ones the amin should follow up. Their missing
   * ticks are rendered beside each name.
   */
  const needsFollow = useMemo(() => {
    return [...(d?.servants || [])]
      .filter((s) => {
        const score = Number(s.score ?? 0)
        return Number(s.attend ?? 0) > 0 && score > 0 && score < 4
      })
      .map((s) => {
        const t = teacherById.get(s.teacher_id)
        return { ...s, phone: t?.phone, phone_2: t?.phone2 ?? t?.phone_2 }
      })
      .sort((a, b) => {
        const sa = Number(a.score ?? 0)
        const sb = Number(b.score ?? 0)
        if (sa !== sb) return sa - sb
        return String(a.teacher_name || '').localeCompare(String(b.teacher_name || ''), 'ar')
      })
  }, [d, teacherById])

  return {
    classes,
    view,
    setView,
    classId,
    setClassId,
    stage,
    pickStage,
    visibleClasses,
    dateMode,
    setDateMode,
    topN,
    setTopN,
    trendN,
    setTrendN,
    showAll,
    data: d,
    loading,
    error,
    refetch,
    sum,
    totalChecks,
    attendPct,
    avg,
    late,
    needsFollow,
    absentMode,
    setAbsentMode,
    absentDate,
    absentServants,
    absentHasSession: Boolean(absentQuery.data?.checks?.length),
    absentLoading: absentQuery.loading,
    absentError: absentQuery.error,
    absentRefetch: absentQuery.refetch,
    perfMetric,
    setPerfMetric,
    perfRank,
    setPerfRank,
    perfOrder,
    setPerfOrder,
    perfKey,
    perfLabel,
    perfServants,
    perfAllSorted,
  }
}
