import { useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useModal } from '../../context/ModalContext'
import { useToast } from '../../context/ToastContext'
import { useUnsavedGuard } from '../../context/UnsavedChangesContext'
import { useDebounced, useQuery } from '../../hooks'
import { useAutoSave } from '../../hooks/useAutoSave'
import { readDraft, writeDraft } from '../../lib/drafts'
import { AttendAPI, BoyAPI } from '../../lib/endpoints'
import { formatDate, lastFridayISO } from '../../lib/format'
import { useRowEdit } from './useRowEdit'
import {
  EMPTY_MARK,
  filterBoys,
  makeupBatches,
  previousAbsentMap,
  rowDiffers,
  saveItems,
  savedIndex,
  savedRecord,
  seedMarks,
  tally,
} from './sheetModel'

/**
 * All of the attendance sheet's state and side effects:
 *   - the working copy (`marks`) and the saved rows it is compared against,
 *   - the date / class / search / gender / view filters,
 *   - saving a new sheet, and editing or cancelling one saved boy,
 *   - guarding navigation while ticks are still unsaved.
 */
export function useAttendanceSheet({ classId, canWrite, setPicked, teamIds = null }) {
  const toast = useToast()
  const modal = useModal()
  const { user } = useAuth()

  const [date, setDate] = useState(lastFridayISO())
  const [search, setSearch] = useState('')
  const [gender, setGender] = useState('all')
  const [view, setView] = useState('all')
  const [marks, setMarks] = useState({})
  const [saving, setSaving] = useState(false)
  // Assignment ids whose flag was switched to a temporary tick: he says he was
  // there that Friday, so saving writes him present on that earlier date.
  const [makeup, setMakeup] = useState(() => new Set())
  // Assignment ids whose already-saved row is unlocked for a correction.
  const [editing, setEditing] = useState(() => new Set())
  const [addOpen, setAddOpen] = useState(false)

  // Local draft key: one backup per user + class + Friday.
  const draftKey =
    classId && date ? `attendance:${user?.id ?? 'me'}:${classId}:${date}` : ''
  const autoErrorRef = useRef(false)

  const debounced = useDebounced(search, 200)

  // The «فريق» filter narrows the sheet to one team; no team = the whole class.
  const teamSet = useMemo(() => (teamIds ? new Set(teamIds) : null), [teamIds])

  const { data, loading, error, refetch, setData } = useQuery(
    async () => {
      const [boys, attends] = await Promise.all([
        BoyAPI.list({ class_id: classId }),
        AttendAPI.list({ class_id: classId, action_date: date }),
      ])
      return {
        boys: teamSet ? boys.filter((boy) => teamSet.has(boy.assignmentId)) : boys,
        attends,
        draftKey: canWrite ? draftKey : '',
      }
    },
    [classId, date, teamIds, canWrite, draftKey],
    { enabled: Boolean(classId) },
  )

  /**
   * The whole Friday history of the class, once, regardless of the date being
   * edited — all it needs from it is "was he there the Friday before?".
   */
  const { data: history, refetch: refetchHistory } = useQuery(
    () => AttendAPI.list({ class_id: classId }),
    [classId],
    { enabled: Boolean(classId) },
  )

  // A quiet local patch of the saved rows must not re-seed (and so reset)
  // the working ticks the servant is still editing.
  const skipReseedRef = useRef(false)
  const patchAttends = (updater) => {
    skipReseedRef.current = true
    setData((prev) => (prev ? { ...prev, attends: updater(prev.attends || []) } : prev))
  }

  // Seed the working copy whenever the source data changes. The first load
  // of a date also restores any local draft that was never saved.
  const restoredKeyRef = useRef('')
  useEffect(() => {
    if (!data) return
    if (skipReseedRef.current) {
      skipReseedRef.current = false
      return
    }
    const seeded = seedMarks(data.attends)
    const dKey = data.draftKey
    if (dKey && restoredKeyRef.current !== dKey) {
      restoredKeyRef.current = dKey
      const draft = readDraft(dKey)
      if (draft?.marks) {
        const known = new Set((data.boys || []).map((b) => String(b.assignmentId)))
        const merged = { ...seeded }
        for (const [id, mark] of Object.entries(draft.marks)) {
          if (!known.has(String(id))) continue
          merged[id] = { ...EMPTY_MARK, ...mark }
        }
        if (JSON.stringify(merged) !== JSON.stringify(seeded)) {
          setMarks(merged)
          setMakeup(
            new Set((draft.makeup || []).map(String).filter((id) => known.has(id))),
          )
          toast.info('تم استرجاع حضور لسه متحفظش — هيتحفظ تلقائياً.')
          return
        }
      }
    }
    setMarks(seeded)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])

  const getMark = (assignmentId) => marks[assignmentId] || EMPTY_MARK

  const setMark = (assignmentId, patch) =>
    setMarks((m) => ({ ...m, [assignmentId]: { ...getMark(assignmentId), ...patch } }))

  const serverById = useMemo(() => savedIndex(data?.attends), [data])

  const isSaved = (assignmentId) => savedRecord(serverById.get(assignmentId))

  /** A saved boy is locked (his chips disabled) until he is opened to edit. */
  const isLocked = (assignmentId) => isSaved(assignmentId) && !editing.has(assignmentId)

  const rowChanged = (assignmentId) => rowDiffers(serverById.get(assignmentId), getMark(assignmentId))

  const { rowSaving, saveRow, cancelRow, persistRow } = useRowEdit({
    getMark,
    serverById,
    setMarks,
    setEditing,
    patchAttends,
    toast,
  })

  /**
   * Only brand-new ticks (boys with no saved present row) drive the global
   * save — a saved boy is changed on his own row through «حفظ» instead.
   */
  const dirty = useMemo(() => {
    for (const boy of data?.boys || []) {
      if (savedRecord(serverById.get(boy.assignmentId))) continue
      if (getMark(boy.assignmentId).present) return true
    }
    return false
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, marks, serverById])

  /** A saved boy opened for edit whose row has changed but is not saved yet. */
  const editingDirty = useMemo(() => {
    for (const id of editing) if (rowDiffers(serverById.get(id), getMark(id))) return true
    return false
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, marks, serverById])

  const unsaved = dirty || editingDirty || makeup.size > 0

  const rows = useMemo(
    () => filterBoys({ boys: data?.boys, query: debounced, gender, view, getMark }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, debounced, gender, view, marks],
  )

  const counts = useMemo(
    () => tally(data?.boys, getMark),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, marks],
  )

  const allDone =
    counts.total > 0 && counts.present + counts.absent === counts.total && counts.present === counts.total

  const previousAbsent = useMemo(
    () => previousAbsentMap(history, date),
    [history, date],
  )

  // A make-up tick only means something while that Friday is still the one he
  // is flagged for. Changing the date/class or refetching after a save rebuilds
  // the map, so drop any tick that no longer applies instead of writing a
  // make-up for a Friday the boy is no longer marked absent on.
  useEffect(() => {
    setMakeup((prev) => {
      if (!prev.size) return prev
      const next = new Set([...prev].filter((assignmentId) => previousAbsent.has(assignmentId)))
      return next.size === prev.size ? prev : next
    })
  }, [previousAbsent])

  /** Switch the previous-Friday flag of one boy to a temporary tick (and back). */
  const toggleMakeup = (assignmentId) => {
    if (!canWrite || !previousAbsent.has(assignmentId)) return
    setMakeup((prev) => {
      const next = new Set(prev)
      if (next.has(assignmentId)) next.delete(assignmentId)
      else next.add(assignmentId)
      return next
    })
  }

  const save = async ({ silent = false } = {}) => {
    setSaving(true)
    try {
      // Only the ticked (present) boys are sent. A boy with no tick simply has
      // no row in the sheet — his absence is the default and is never written
      // as false, so he is left exactly as he already was.
      const items = saveItems(data?.boys, isSaved, getMark)

      // An empty sheet is valid (nobody showed up) — nothing to write, and the
      // API rejects an empty bulk, so the call is skipped.
      if (items.length) await AttendAPI.saveBulk({ date, items })

      // The corrected "he was actually there" ticks are written on the Friday
      // each one was flagged for — one bulk per date, because the payload
      // carries a single date.
      for (const batch of makeupBatches(makeup, previousAbsent))
        await AttendAPI.saveBulk(batch)

      // Any saved boy left open in edit mode is flushed alongside the new ticks.
      for (const id of editing) if (rowChanged(id)) await persistRow(id)
      setEditing(new Set())
      setMakeup(new Set())
      if (draftKey) writeDraft(draftKey, null)
      autoErrorRef.current = false

      if (!silent) toast.success(`تم حفظ حضور ${formatDate(date)}.`)
      // Patch the saved rows locally instead of refetching the whole sheet:
      // the list, the ticks and the scroll must stay exactly as they are.
      const freshAttends = await AttendAPI.list({ class_id: classId, action_date: date })
      patchAttends(() => freshAttends || [])
      // Only a make-up tick belongs to an older Friday, so only then does the
      // previous-Friday flag need to be read again.
      if (makeup.size) await refetchHistory()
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
    if (!unsaved) {
      if (wasDirtyRef.current) writeDraft(data.draftKey, null)
      wasDirtyRef.current = false
      return undefined
    }
    wasDirtyRef.current = true
    const timer = setTimeout(() => {
      writeDraft(data.draftKey, { marks, makeup: [...makeup] })
    }, 300)
    return () => clearTimeout(timer)
  }, [canWrite, data, draftKey, unsaved, marks, makeup])

  // Auto-save every 60 seconds while the sheet still has unsaved changes.
  const { autoSavedAt, autoSaveFailed } = useAutoSave({
    enabled: canWrite && !addOpen,
    dirty: unsaved,
    saving,
    save,
  })

  // Warn before leaving with a Friday sheet that still has unsaved ticks.
  useUnsavedGuard(
    canWrite && unsaved,
    save,
    `في حضور لسه متسجلش للجمعة ${formatDate(date)}.`,
  )

  /**
   * Opening the quick "add boy" form reloads the sheet, which would wipe any
   * ticks not saved yet — so offer to save them first.
   */
  const openAddBoy = async () => {
    if (canWrite && unsaved) {
      const ok = await modal.confirm({
        title: 'إضافة ولد جديد؟',
        message: 'في حضور لسه متسجلش. تحب تحفظه الأول قبل ما تفتح إضافة الولد؟',
        confirmLabel: 'حفظ ومتابعة',
        kind: 'primary',
      })
      if (!ok) return
      const ok2 = await save()
      if (!ok2) return
    }
    setAddOpen(true)
  }

  /** Switching the date reloads the sheet — confirm first when it is dirty. */
  const changeDate = async (next) => {
    if (next === date) return
    if (canWrite && unsaved) {
      const ok = await modal.confirm({
        title: 'تغيير التاريخ؟',
        message: 'في حضور لسه متسجلش. لو غيّرت التاريخ هتخسره.',
        confirmLabel: 'غيّر التاريخ',
        kind: 'danger',
      })
      if (!ok) return
      if (draftKey) writeDraft(draftKey, null)
    }
    setDate(next)
  }

  /** Switching the class (global mode) reloads the sheet — confirm first. */
  const changeClass = async (next) => {
    if (!next || next === classId) return
    if (canWrite && unsaved) {
      const ok = await modal.confirm({
        title: 'تغيير الفصل؟',
        message: 'في حضور لسه متسجلش. لو غيّرت الفصل هتخسره.',
        confirmLabel: 'غيّر الفصل',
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
    gender,
    setGender,
    view,
    setView,
    addOpen,
    setAddOpen,
    data,
    loading,
    error,
    refetch,
    saving,
    autoSavedAt,
    autoSaveFailed,
    editing,
    setEditing,
    rowSaving,
    getMark,
    setMark,
    isLocked,
    rowChanged,
    saveRow,
    cancelRow,
    save,
    openAddBoy,
    changeDate,
    changeClass,
    unsaved,
    rows,
    counts,
    allDone,
    previousAbsent,
    makeup,
    toggleMakeup,
  }
}
