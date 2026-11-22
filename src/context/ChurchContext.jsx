import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { useAuth } from './AuthContext'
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
  const { user, ready } = useAuth()
  const [churches, setChurches] = useState([])
  const [selectedChurchId, setSelectedChurchId] = useState(readStoredChurch)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [version, setVersion] = useState(0)

  const userId = user?.id ?? null
  const isSuperAdmin = user?.role === 'super_admin'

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

    let cancelled = false
    setLoading(true)

    ChurchAPI.list()
      .then((data) => {
        if (cancelled) return
        const list = Array.isArray(data) ? data : []
        setChurches(list)
        setError(null)

        // A tenant sees exactly its own church; the API is the authority and
        // ignores any filter header, so do not keep a value that only applies
        // to the platform owner.
        if (!isSuperAdmin) {
          setSelectedChurchId(null)
          writeStoredChurch(null)
          return
        }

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

  return <ChurchContext.Provider value={value}>{children}</ChurchContext.Provider>
}

export function useChurch() {
  const ctx = useContext(ChurchContext)
  if (!ctx) throw new Error('useChurch must be used inside <ChurchProvider>')
  return ctx
}
