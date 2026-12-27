import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { useAuth } from './AuthContext'
import { Button } from '../components/ui/Button'
import { Field, Select } from '../components/ui/Field'
import { Modal } from '../components/ui/Modal'
import { setChurchGuard } from '../lib/api'
import { ChurchAPI } from '../lib/endpoints'

const ChurchContext = createContext(null)
const CHURCH_KEY = 'fasly_church_id'

function readStoredChurch() {
  try {
    const raw = localStorage.getItem(CHURCH_KEY)
    if (!raw) return null
    const id = Number(raw)
    return Number.isFinite(id) && id > 0 ? id : null
  } catch {
    return null
  }
}

function writeStoredChurch(id) {
  try {
    if (id === null) localStorage.removeItem(CHURCH_KEY)
    else localStorage.setItem(CHURCH_KEY, String(id))
  } catch {
    /* private mode / storage disabled — the in-memory choice still works */
  }
}

/**
 * ChurchProvider — manages the globally-selected church filter.
 *
 * The platform owner can narrow every screen to one church from the header;
 * a tenant login is always pinned to its own church by the API, so its stored
 * value is cleared instead of being sent as a stale filter.
 *
 * The choice is kept in localStorage and api.js attaches it to every request.
 * Switching it reloads the page: `AuthContext` loads the class catalogue once,
 * and the catalogue itself changes with the selected church.
 */
export function ChurchProvider({ children }) {
  const { user, ready, isSuperAdmin, refreshClasses } = useAuth()
  const [churches, setChurches] = useState([])
  const [selectedChurchId, setSelectedChurchId] = useState(readStoredChurch)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [version, setVersion] = useState(0)
  // طلب «اختر الكنيسة» قبل أي إضافة/تعديل من السوبر أدمن من غير كنيسة.
  const [churchPrompt, setChurchPrompt] = useState(null)
  const [promptPick, setPromptPick] = useState('')

  const userId = user?.id ?? null
  // Church picker is platform-owner only (super_admin / role_id 6).

  /** Re-read the directory after the churches page creates / edits / deletes. */
  const refreshChurches = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    // Wait for AuthContext to restore the session first: clearing storage while
    // `user` is still null would throw away the owner's saved church on every
    // page load.
    if (!ready) return undefined

    if (!userId) {
      setChurches([])
      setSelectedChurchId(null)
      setLoading(false)
      setError(null)
      writeStoredChurch(null)
      return undefined
    }

    // Only the platform owner (super_admin, role_id 6) may use the church filter.
    if (!isSuperAdmin) {
      setChurches([])
      setSelectedChurchId(null)
      setLoading(false)
      setError(null)
      writeStoredChurch(null)
      return undefined
    }

    let cancelled = false
    setLoading(true)

    ChurchAPI.list()
      .then((data) => {
        if (cancelled) return
        const list = Array.isArray(data) ? data : []
        setChurches(list)
        setError(null)

        const stored = readStoredChurch()
        if (stored !== null && !list.some((church) => church.id === stored)) {
          // A church selected in an older session was deleted. Drop it and
          // reload once so the class catalogue is refetched without it.
          writeStoredChurch(null)
          setSelectedChurchId(null)
          window.location.reload()
          return
        }
        setSelectedChurchId(stored)
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err)
          console.error('Failed to load churches:', err)
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [ready, userId, isSuperAdmin, version])

  /**
   * The header picker. `''` means "كل الكنائس" (the platform owner only); any
   * other value is a church id. The reload is deliberate — classes are cached
   * once in AuthContext and must be reloaded under the new tenant.
   */
  const handleChurchChange = (e) => {
    const raw = e.target.value
    const id = raw === '' ? null : Number(raw)
    setSelectedChurchId(id)
    writeStoredChurch(id)
    window.location.reload()
  }

  const selectChurch = useCallback((id) => {
    const next = id === null || id === '' ? null : Number(id)
    setSelectedChurchId(next)
    writeStoredChurch(next)
    window.location.reload()
  }, [])

  // Every write from the platform owner without a chosen church asks first.
  useEffect(() => {
    if (!isSuperAdmin) {
      setChurchGuard(null)
      return undefined
    }
    setChurchGuard((path) => {
      if (selectedChurchId) return Promise.resolve()
      const clean = String(path || '')
      if (
        clean.startsWith('/auth/') ||
        clean.startsWith('/churches') ||
        clean.startsWith('/saas/')
      ) {
        return Promise.resolve()
      }
      return new Promise((resolve, reject) => {
        setPromptPick((current) =>
          current || (churches[0]?.id ? String(churches[0].id) : ''),
        )
        setChurchPrompt({ resolve, reject })
      })
    })
    return () => setChurchGuard(null)
  }, [isSuperAdmin, selectedChurchId, churches])

  const confirmPromptChurch = () => {
    const id = Number(promptPick)
    if (!id) return
    writeStoredChurch(id)
    setSelectedChurchId(id)
    setChurchPrompt(null)
    const pending = churchPrompt
    setChurchPrompt(null)
    refreshClasses().catch(() => {})
    pending?.resolve?.()
  }

  const cancelPromptChurch = () => {
    const pending = churchPrompt
    setChurchPrompt(null)
    pending?.reject?.(new Error('اختر الكنيسة الأول عشان تكمل.'))
  }

  const value = {
    churches,
    selectedChurchId,
    setSelectedChurchId,
    selectChurch,
    handleChurchChange,
    refreshChurches,
    isSuperAdmin,
    loading,
    error,
  }

  return (
    <ChurchContext.Provider value={value}>
      {children}
      {churchPrompt && (
        <Modal
          open
          title="اختر الكنيسة"
          sub="اختار الكنيسة الأول قبل الإضافة أو التعديل."
          onClose={cancelPromptChurch}
          footer={
            <>
              <Button variant="secondary" onClick={cancelPromptChurch}>
                إلغاء
              </Button>
              <Button
                variant="primary"
                disabled={!promptPick}
                onClick={confirmPromptChurch}
              >
                تأكيد
              </Button>
            </>
          }
        >
          <Field label="الكنيسة" required htmlFor="church-required">
            <Select
              id="church-required"
              value={promptPick}
              onChange={(event) => setPromptPick(event.target.value)}
              searchable
            >
              <option value="">— اختار الكنيسة —</option>
              {churches.map((church) => (
                <option key={church.id} value={church.id}>
                  {church.name}
                </option>
              ))}
            </Select>
          </Field>
        </Modal>
      )}
    </ChurchContext.Provider>
  )
}

export function useChurch() {
  const ctx = useContext(ChurchContext)
  if (!ctx) throw new Error('useChurch must be used inside <ChurchProvider>')
  return ctx
}
