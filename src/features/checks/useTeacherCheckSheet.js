import { useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useModal } from '../../context/ModalContext'
import { useToast } from '../../context/ToastContext'
import { useUnsavedGuard } from '../../context/UnsavedChangesContext'
import { useDebounced, useQuery } from '../../hooks'
import { useAutoSave } from '../../hooks/useAutoSave'
import { readDraft, writeDraft } from '../../lib/drafts'
import { CheckAPI, TeacherAPI } from '../../lib/endpoints'
import { normalizeSearch } from '../../lib/search'
import { formatDate, lastFridayISO } from '../../lib/format'
import { EMPTY_MARK, FLAGS } from './constants'

/** State, queries and save/guard logic behind the servant check sheet. */
export function useTeacherCheckSheet({ classId, setPicked, canWrite }) {
  const toast = useToast()
  const modal = useModal()
  const { user } = useAuth()

  const [date, setDate] = useState(lastFridayISO())
  const [search, setSearch] = useState('')
  const [marks, setMarks] = useState({})
  const [saving, setSaving] = useState(false)

  // Local draft key: one backup per user + class + Friday.
  const draftKey = classId && date ? `checks:${user?.id ?? 'me'}:${classId}:${date}` : ''
  const autoErrorRef = useRef(false)

  const debounced = useDebounced(search, 200)

  const { data, loading, error, refetch, setData } = useQuery(
    async () => {
      const [teachers, checks] = await Promise.all([
        TeacherAPI.list({ class_id: classId }),
        CheckAPI.list({ class_id: classId, action_date: date }),
      ])
      return { teachers, checks, draftKey: canWrite ? draftKey : '' }
    },
    [classId, date, canWrite, draftKey],
    { enabled: Boolean(classId) },
  )

  // Seed the working copy; the first load of a date also restores any local
  // draft that was never saved.
  const restoredKeyRef = useRef('')
  useEffect(() => {
    if (!data) return
    const seeded = {}
    for (const c of data.checks || []) {
      seeded[c.teacherAssignmentId] = {
        attend: c.attend,
        prepare: c.prepare,
        liturgy: c.liturgy,
        follow: c.follow,
        teachers_meeting: c.teachers_meeting,
        note: c.note || '',
      }
    }
    const dKey = data.draftKey
    if (dKey && restoredKeyRef.current !== dKey) {
      restoredKeyRef.current = dKey
      const draft = readDraft(dKey)
      if (draft?.marks) {
        const known = new Set((data.teachers || []).map((t) => String(t.assignmentId)))
        const merged = { ...seeded }
        for (const [id, mark] of Object.entries(draft.marks)) {
          if (!known.has(String(id))) continue
          merged[id] = { ...EMPTY_MARK, ...mark }
        }
        if (JSON.stringify(merged) !== JSON.stringify(seeded)) {
          setMarks(merged)
          toast.info('تم استرجاع متابعة لسه متحفظتش — هتتحفظ تلقائياً.')
          return
        }
      }
    }
    setMarks(seeded)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])

  const getMark = (id) => marks[id] || EMPTY_MARK

  const setFlag = (id, flag, value) =>
    setMarks((m) => ({ ...m, [id]: { ...getMark(id), [flag]: value } }))

  const rows = useMemo(() => {
    const q = normalizeSearch(debounced)
    return (data?.teachers || []).filter((t) => !q || normalizeSearch(t.fullName).includes(q))
  }, [data, debounced])

  const dirty = useMemo(() => {
    if (!data) return false
    const server = new Map((data.checks || []).map((c) => [c.teacherAssignmentId, c]))
    for (const t of data.teachers || []) {
      const local = marks[t.assignmentId]
      const remote = server.get(t.assignmentId)
      if (!remote && !local) continue
      if (!remote) return true
      const l = local || EMPTY_MARK
      for (const f of FLAGS.map((x) => x.key)) {
        if (Boolean(l[f]) !== Boolean(remote[f])) return true
      }
      if ((l.note || '') !== (remote.note || '')) return true
    }
    return false
  }, [data, marks])

  const stats = useMemo(() => {
    const total = data?.teachers?.length || 0
    const done = (data?.teachers || []).filter((t) => getMark(t.assignmentId).attend).length
    return { total, done }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, marks])

  const setAllPresent = (value) => {
    setMarks((m) => {
      const next = { ...m }
      for (const t of data?.teachers || []) next[t.assignmentId] = { ...getMark(t.assignmentId), attend: value }
      return next
    })
  }

  const askNote = async (teacher) => {
    const note = await modal.prompt({ title: `ملاحظة — ${teacher.fullName}`, value: getMark(teacher.assignmentId).note })
    if (note !== null) setMarks((m) => ({ ...m, [teacher.assignmentId]: { ...getMark(teacher.assignmentId), note } }))
  }

  const save = async ({ silent = false } = {}) => {
    setSaving(true)
    try {
      // Every servant is sent so clearing his last tick removes his row; the
      // API stores TRUE or NULL only, and a line with nothing ticked is
      // dropped instead of being saved as "absent".
      const items = (data?.teachers || []).map((t) => ({
        teacherAssignmentId: t.assignmentId,
        ...getMark(t.assignmentId),
        note: getMark(t.assignmentId).note || null,
      }))
      if (items.length) await CheckAPI.saveBulk({ date, items })
      if (draftKey) writeDraft(draftKey, null)
      autoErrorRef.current = false
      if (!silent) toast.success(`تم حفظ متابعة ${formatDate(date)}.`)
      // Patch the saved rows locally instead of refetching the whole sheet:
      // the list, the ticks and the scroll must stay exactly as they are.
      setData((prev) =>
        prev
          ? {
              ...prev,
              checks: items.map((item) => ({
                teacherAssignmentId: item.teacherAssignmentId,
                attend: Boolean(item.attend),
                prepare: Boolean(item.prepare),
                liturgy: Boolean(item.liturgy),
                follow: Boolean(item.follow),
                teachers_meeting: Boolean(item.teachers_meeting),
                note: item.note || '',
              })),
            }
          : prev,
      )
      return true
    } catch (err) {
      // A failed auto-save toasts once; the save bar shows the retry notice.
      if (!silent || !autoErrorRef.current) toast.error(err.message)
      autoErrorRef.current = true
      return false
    } finally {
      setSaving(false)
    }
  }

  // Mirror unsaved ticks into localStorage so a refresh, a closed tab or a
  // failed request never loses them; cleared when the sheet is fully saved.
  const wasDirtyRef = useRef(false)
  useEffect(() => {
    if (!canWrite || !data?.draftKey || data.draftKey !== draftKey) return undefined
    if (!dirty) {
      if (wasDirtyRef.current) writeDraft(data.draftKey, null)
      wasDirtyRef.current = false
      return undefined
    }
    wasDirtyRef.current = true
    const timer = setTimeout(() => writeDraft(data.draftKey, { marks }), 300)
    return () => clearTimeout(timer)
  }, [canWrite, data, draftKey, dirty, marks])

  // Auto-save every 60 seconds while the sheet still has unsaved changes.
  const { autoSavedAt, autoSaveFailed } = useAutoSave({
    enabled: canWrite,
    dirty,
    saving,
    save,
  })

  // Warn before leaving with a check sheet that still has unsaved ticks.
  useUnsavedGuard(canWrite && dirty, save, `فيه تعديلات متابعة لسه متحفظتش ليوم ${formatDate(date)}.`)

  /** Switching the date reloads the sheet — confirm first when it is dirty. */
  const changeDate = async (next) => {
    if (next === date) return
    if (canWrite && dirty) {
      const ok = await modal.confirm({
        title: 'تغيير التاريخ؟',
        message: 'فيه تعديلات متابعة لسه متحفظتش. لو غيّرت التاريخ هتخسرها.',
        confirmLabel: 'تغيير والتجاهل',
        kind: 'danger',
      })
      if (!ok) return
      if (draftKey) writeDraft(draftKey, null)
    }
    setDate(next)
  }

  /** Switching the class reloads the sheet — confirm first when it is dirty. */
  const changeClass = async (next) => {
    if (!next || next === classId) return
    if (canWrite && dirty) {
      const ok = await modal.confirm({
        title: 'تغيير الفصل؟',
        message: 'فيه تعديلات متابعة لسه متحفظتش. لو غيّرت الفصل هتخسرها.',
        confirmLabel: 'تغيير والتجاهل',
        kind: 'danger',
      })
      if (!ok) return
      if (draftKey) writeDraft(draftKey, null)
    }
    setPicked(next)
  }

  return {
    date,
    search,
    setSearch,
    marks,
    saving,
    autoSavedAt,
    autoSaveFailed,
    data,
    loading,
    error,
    refetch,
    rows,
    dirty,
    stats,
    getMark,
    setFlag,
    setAllPresent,
    askNote,
    save,
    changeDate,
    changeClass,
  }
}
