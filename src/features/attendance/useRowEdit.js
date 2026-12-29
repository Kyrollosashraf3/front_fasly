import { useState } from 'react'
import { AttendAPI } from '../../lib/endpoints'

/**
 * Editing one already-saved boy: his row is unlocked, corrected and saved on
 * its own (or thrown away) without touching the rest of the sheet.
 */
export function useRowEdit({ getMark, serverById, setMarks, setEditing, patchAttends, toast }) {
  const [rowSaving, setRowSaving] = useState(null)

  /**
   * Persist one already-saved boy: refresh his row while present, remove it
   * when he is unticked — so an absent boy keeps no row at all.
   */
  const persistRow = async (assignmentId) => {
    const record = serverById.get(assignmentId)
    if (!record) return
    const mark = getMark(assignmentId)
    if (mark.present) {
      await AttendAPI.update(record.id, {
        present: true,
        liturgy: mark.liturgy ? true : null,
        note: mark.note || null,
      })
      patchAttends?.((rows) =>
        rows.map((row) =>
          String(row.id) === String(record.id)
            ? {
                ...row,
                present: true,
                liturgy: mark.liturgy ? true : null,
                note: mark.note || '',
              }
            : row,
        ),
      )
    } else {
      await AttendAPI.remove(record.id)
      patchAttends?.((rows) => rows.filter((row) => String(row.id) !== String(record.id)))
    }
  }

  /** Save one opened boy on his own row, without touching anyone else. */
  const saveRow = async (assignmentId) => {
    setRowSaving(assignmentId)
    try {
      await persistRow(assignmentId)
      toast.success('تم حفظ تعديل الحضور.')
      setEditing((s) => {
        const next = new Set(s)
        next.delete(assignmentId)
        return next
      })
      return true
    } catch (err) {
      toast.error(err.message)
      return false
    } finally {
      setRowSaving(null)
    }
  }

  /** Leave edit mode, throwing the row's local change away. */
  const cancelRow = (assignmentId) => {
    const record = serverById.get(assignmentId)
    if (record) {
      setMarks((m) => ({
        ...m,
        [assignmentId]: {
          present: record.present,
          liturgy: record.liturgy ?? false,
          note: record.note || '',
        },
      }))
    }
    setEditing((s) => {
      const next = new Set(s)
      next.delete(assignmentId)
      return next
    })
  }

  return { rowSaving, saveRow, cancelRow, persistRow }
}
