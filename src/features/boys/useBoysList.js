import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useModal } from '../../context/ModalContext'
import { useToast } from '../../context/ToastContext'
import { useClassScope, useDebounced, useQuery } from '../../hooks'
import { BoyAPI } from '../../lib/endpoints'
import { normalizeSearch } from '../../lib/search'
import { classesForStage } from '../../lib/stages'

/** Query, filters and dialogs for the boys list page. */
export function useBoysList() {
  const { classLabel, can, user, allClassesLabel } = useAuth()
  const { classId, multi, classes, picked, setPicked } = useClassScope()
  const toast = useToast()
  const modal = useModal()

  const allClasses = !classId
  const label = allClasses ? allClassesLabel : classLabel(classId)

  // Staff may add/edit boys; only managers may delete or bulk-import them.
  const canManageBoys = can.writeBoys(user)
  const canWrite = can.writeDirectory(user)

  const [search, setSearch] = useState('')
  const [flag, setFlag] = useState('all')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [viewing, setViewing] = useState(null)
  const [importResult, setImportResult] = useState(null)
  const [dupsOpen, setDupsOpen] = useState(false)
  // Bumped with every write to the directory, so the duplicate scan re-runs on
  // the next look rather than showing a boy who has since been merged or deleted.
  const [dupsVersion, setDupsVersion] = useState(0)

  // A stage choice narrows the class menu and, with no class picked, applies
  // itself to the whole page: every class of the stage answers at once.
  const [stage, setStage] = useState('')
  const visibleClasses = useMemo(() => classesForStage(classes, stage), [classes, stage])
  const stageIds = stage && !classId ? visibleClasses.map((c) => c.id) : []
  const pickStage = (next) => {
    setStage(next)
    setPicked('')
  }

  const debounced = useDebounced(search, 220)

  const { data: boys, loading, error, refetch, setData } = useQuery(
    () => {
      if (stageIds.length) {
        return Promise.all(stageIds.map((id) => BoyAPI.list({ class_id: id }))).then((lists) =>
          lists.flat(),
        )
      }
      return BoyAPI.list({ class_id: classId || undefined })
    },
    [classId, stageIds.join(',')],
  )

  // Moving to another class keeps this page instance alive, so an open dialog
  // from the old one would stay on screen holding the old class's data.
  useEffect(() => {
    setFormOpen(false)
    setEditing(null)
    setViewing(null)
    setDupsOpen(false)
  }, [classId])

  const reload = () => {
    refetch()
    setDupsVersion((v) => v + 1)
  }

  /** Patch one row in place — used after a GPS capture so the pin flips at once. */
  const patchBoy = (assignmentId, patch) => {
    setData((list) =>
      (list || []).map((boy) =>
        boy.assignmentId === assignmentId ? { ...boy, ...patch } : boy,
      ),
    )
  }

  const rows = useMemo(() => {
    const q = normalizeSearch(debounced)
    return (boys || []).filter((b) => {
      if (flag === 'flagged' && !b.issueFlag) return false
      if (!q) return true
      return (
        normalizeSearch(b.fullName).includes(q) ||
        normalizeSearch(b.phone).includes(q) ||
        normalizeSearch(b.address).includes(q) ||
        normalizeSearch(b.zone).includes(q)
      )
    })
  }, [boys, debounced, flag])

  const flaggedCount = (boys || []).filter((b) => b.issueFlag).length

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }

  const openEdit = (boy) => {
    setEditing(boy)
    setFormOpen(true)
  }

  const remove = async (boy) => {
    const ok = await modal.confirm({
      title: `إنهاء ارتباط "${boy.fullName}"؟`,
      message:
        'هيتم إنهاء ارتباطه بالفصل مع الاحتفاظ ببياناته وحضوره وافتقاده. تقدر ترجّعه في أي وقت.',
      confirmLabel: 'إنهاء الارتباط',
    })
    if (!ok) return
    try {
      await BoyAPI.remove(boy.assignmentId)
      toast.success('تم إنهاء ارتباط الولد.')
      reload()
    } catch (err) {
      toast.error(err.message)
    }
  }

  return {
    classLabel,
    classId,
    multi,
    classes,
    picked,
    setPicked,
    stage,
    pickStage,
    visibleClasses,
    toast,
    allClasses,
    label,
    canManageBoys,
    canWrite,
    search,
    setSearch,
    flag,
    setFlag,
    formOpen,
    setFormOpen,
    editing,
    viewing,
    setViewing,
    importResult,
    setImportResult,
    dupsOpen,
    setDupsOpen,
    dupsVersion,
    reload,
    patchBoy,
    boys,
    loading,
    error,
    refetch,
    rows,
    flaggedCount,
    openCreate,
    openEdit,
    remove,
  }
}
