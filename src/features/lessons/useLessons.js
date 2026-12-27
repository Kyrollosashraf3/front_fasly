/**
 * useLessons — data hooks for the class-plan module.
 *
 * Reads are `useQuery` calls with primitive deps; every write lives in its own
 * hook, so a screen never tracks a saving flag by hand.
 */

import { useCallback, useState } from 'react'
import { useQuery } from '../../hooks'
import {
  DirectoryAPI,
  LessonAPI,
  LessonAssignAPI,
  LessonExcelAPI,
  LessonTypeAPI,
  MissionAPI,
  PlanAPI,
} from '../../lib/endpoints'

/* ------------------------------------------------------------------ reads */
export function useLessonTypes() {
  return useQuery(() => LessonTypeAPI.list(), [])
}

export function useLessons({ kind = '', q = '', isActive = '', classId = '' } = {}) {
  return useQuery(
    () =>
      LessonAPI.list({
        kind: kind || undefined,
        q: q || undefined,
        isActive: isActive === '' ? undefined : isActive,
        classId: classId || undefined,
      }),
    [kind, q, String(isActive), String(classId)],
  )
}

export function usePlan(classId, dateFrom, dateTo) {
  return useQuery(
    () => PlanAPI.list({ classId, dateFrom, dateTo }),
    [String(classId ?? ''), dateFrom || '', dateTo || ''],
    { enabled: Boolean(classId && dateFrom && dateTo) },
  )
}

export function usePlanOverview(dateFrom, dateTo) {
  return useQuery(
    () => PlanAPI.overview({ dateFrom, dateTo }),
    [dateFrom || '', dateTo || ''],
    { enabled: Boolean(dateFrom && dateTo) },
  )
}

export function useMyMissions(dateFrom, dateTo) {
  return useQuery(
    () => MissionAPI.mine({ dateFrom, dateTo }),
    [dateFrom || '', dateTo || ''],
    { enabled: Boolean(dateFrom && dateTo) },
  )
}

/** Active servants of one class — their ids are assignment ids. */
export function useClassTeachers(classId) {
  return useQuery(
    () => DirectoryAPI.teachers({ classId }),
    [String(classId ?? '')],
    { enabled: Boolean(classId) },
  )
}

export function useLessonMissions(assignId) {
  return useQuery(
    () => MissionAPI.list({ assignId }),
    [String(assignId ?? '')],
    { enabled: Boolean(assignId) },
  )
}

/* --------------------------------------------------------------- mutations */
function usePending() {
  const [pending, setPending] = useState('')
  const run = useCallback(async (key, action) => {
    setPending(key)
    try {
      return await action()
    } finally {
      setPending('')
    }
  }, [])
  return [pending, run]
}

/** Create / edit / delete a library lesson. */
export function useLessonActions() {
  const [pending, run] = usePending()
  return {
    pending,
    create: (body) => run('create', () => LessonAPI.create(body)),
    update: (lessonId, body) => run('update', () => LessonAPI.update(lessonId, body)),
    remove: (lessonId) => run('remove', () => LessonAPI.remove(lessonId)),
  }
}

/** Reschedule / skip / reorder / add / delete one class's plan rows. */
export function useAssignmentActions() {
  const [pending, run] = usePending()
  return {
    pending,
    add: (lessonId, items) => run('add', () => LessonAssignAPI.add(lessonId, items)),
    update: (assignId, body) =>
      run('update', () => LessonAssignAPI.update(assignId, body)),
    remove: (assignId, force = false) =>
      run('remove', () => LessonAssignAPI.remove(assignId, force)),
    reorder: (body) => run('reorder', () => PlanAPI.reorder(body)),
    /** استيراد توزيعات من ملف اكسيل واحد. */
    importFile: (file) =>
      run('import', () => LessonExcelAPI.importFile(file)),
  }
}

/** Replace the servants responsible for one assignment. */
export function useMissionActions() {
  const [pending, run] = usePending()
  return {
    pending,
    replace: (assignId, teacherAssignmentIds) =>
      run('missions', () => LessonAssignAPI.replaceMissions(assignId, teacherAssignmentIds)),
  }
}
