import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useQuery } from '../../hooks'
import { GroupAPI } from '../../lib/endpoints'

/** Query, filters and dialogs for the groups board. */
export function useGroups() {
  const { user, can, classes, classReady } = useAuth()
  const toast = useToast()

  const canWrite = can.writeGroups(user)

  const [classId, setClassId] = useState('')
  const [activeId, setActiveId] = useState('')
  const [busyId, setBusyId] = useState(null)

  const effectiveClassId = classId || (classReady && classes[0] ? String(classes[0].id) : '')

  // The board always shows one class; keep the picker on the first until it
  // is changed (or the remembered class disappears).
  useEffect(() => {
    if (!classReady || !classes.length) return
    if (!classId || !classes.some((c) => String(c.id) === String(classId))) {
      setClassId(String(classes[0].id))
    }
  }, [classReady, classes, classId])

  // A servant belongs to one class, so a class switch closes his group.
  useEffect(() => {
    setActiveId('')
  }, [effectiveClassId])

  const { data, loading, error, refetch } = useQuery(
    () => GroupAPI.list(effectiveClassId ? { class_id: effectiveClassId } : {}),
    [effectiveClassId],
    { enabled: Boolean(classReady && effectiveClassId) },
  )

  const servants = useMemo(
    () =>
      (data?.groups || []).map((g) => ({
        id: String(g.teacherAssignmentId),
        name: g.teacherName,
        boys: g.boys || [],
      })),
    [data],
  )

  const active = servants.find((s) => s.id === activeId) || null
  const unassigned = data?.unassigned || []

  /** One mutation at a time: keeps double clicks from racing each other. */
  const run = async (boy, action, message) => {
    if (!canWrite || busyId != null) return false
    setBusyId(boy.assignmentId)
    try {
      const res = await action()
      toast.success(message(res))
      refetch()
      return true
    } catch (err) {
      toast.error(err.message)
      return false
    } finally {
      setBusyId(null)
    }
  }

  const teacherName = (teacherAssignmentId) =>
    servants.find((s) => String(s.id) === String(teacherAssignmentId))?.name || 'الخادم'

  /** Add an unassigned boy to a servant's group. */
  const assign = (boy, teacherAssignmentId) =>
    run(
      boy,
      () => GroupAPI.assign(Number(teacherAssignmentId), [boy.assignmentId]),
      () => `اتضاف ${boy.fullName} لمجموعة ${teacherName(teacherAssignmentId)}.`,
    )

  /** Take a boy out of one servant's group — his other groups stay. */
  const remove = (boy, teacherAssignmentId = active?.id) =>
    run(
      boy,
      () => GroupAPI.unassign([boy.assignmentId], teacherAssignmentId),
      () =>
        `شيلنا ${boy.fullName} من مجموعة ${
          teacherName(teacherAssignmentId) || 'الخادم'
        }.`,
    )

  /** Add a boy to another servant too; the groups he is already in stay. */
  const move = (boy, teacherAssignmentId) =>
    run(
      boy,
      () => GroupAPI.assign(Number(teacherAssignmentId), [boy.assignmentId]),
      (res) =>
        res?.assigned
          ? `اتضاف ${boy.fullName} لمجموعة ${teacherName(teacherAssignmentId)} كمان.`
          : `${boy.fullName} كان موجود في مجموعة ${teacherName(teacherAssignmentId)}.`,
    )

  return {
    classes,
    canWrite,
    classId: effectiveClassId,
    setClassId,
    data,
    loading,
    error,
    refetch,
    servants,
    active,
    activeId,
    setActiveId,
    unassigned,
    busyId,
    assign,
    remove,
    move,
  }
}
