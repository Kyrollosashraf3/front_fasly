import { useEffect, useRef, useState } from 'react'

/** How often an unsaved sheet is written to the API on its own. */
export const AUTO_SAVE_INTERVAL_MS = 30000

/**
 * useAutoSave — presses «حفظ» for the servant every 30 seconds while the
 * sheet has unsaved changes. `save` is called with `{ silent: true }` so the
 * periodic save does not throw a success toast each time; the save bar shows
 * the last auto-save time instead. A failed auto-save keeps the sheet dirty
 * and retries on the next tick.
 */
export function useAutoSave({
  enabled = true,
  dirty,
  saving,
  save,
  intervalMs = AUTO_SAVE_INTERVAL_MS,
}) {
  const [autoSavedAt, setAutoSavedAt] = useState(null)
  const [autoSaveFailed, setAutoSaveFailed] = useState(false)
  const saveRef = useRef(save)

  useEffect(() => {
    saveRef.current = save
  })

  useEffect(() => {
    if (!enabled || !dirty || saving) return undefined
    const timer = setTimeout(async () => {
      try {
        const ok = await saveRef.current({ silent: true })
        if (ok === false) {
          setAutoSaveFailed(true)
        } else {
          setAutoSaveFailed(false)
          setAutoSavedAt(Date.now())
        }
      } catch {
        setAutoSaveFailed(true)
      }
    }, intervalMs)
    return () => clearTimeout(timer)
  }, [enabled, dirty, saving, intervalMs])

  return { autoSavedAt, autoSaveFailed }
}
