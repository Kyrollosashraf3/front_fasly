import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import {
  clearAssignmentId,
  clearToken,
  getToken,
  setAssignmentId,
  setToken,
  setUnauthorizedHandler,
} from '../lib/api'
import { AuthAPI, ClassAPI, setDirectoryAcademicYear } from '../lib/endpoints'
import { listenForResubscribe, syncPush } from '../lib/push'
import {
  can,
  canonicalRoleName,
  isAbona,
  isGeneralAdmin,
  isSuperAdmin,
  makeCan,
  ROLES,
  ROLE_NAMES,
} from '../lib/roles'

const ASSIGNMENT_STORAGE_KEY = 'fasly_active_assignment_id'

const AuthContext = createContext(null)

/** One assignment row from `/auth/me.assignments` -> canonical shape. */
function normaliseAssignment(raw) {
  if (!raw) return null
  const roleName = canonicalRoleName(
    raw.role_name ?? raw.roleName ?? raw.role?.name ?? ROLE_NAMES[raw.role_id] ?? '',
  )
  return {
    id: raw.id,
    personId: raw.person_id ?? raw.personId ?? null,
    roleId: raw.role_id ?? raw.roleId ?? null,
    roleName,
    role: raw.role ?? (roleName ? { name: roleName } : null),
    classId: raw.class_id ?? raw.classId ?? null,
    className: raw.class_name ?? raw.className ?? '',
    churchId: raw.church_id ?? raw.churchId ?? null,
    isActive: raw.is_active !== false,
  }
}

/**
 * AuthContext — session + identity + assignments + class catalogue.
 *
 * Person + assignment architecture:
 *   - /auth/me         -> the login account: person_id + *his own* assignments
 *   - /classes         -> the class catalogue, narrowed to the active assignment
 *
 * `/user-assignments` is intentionally NOT used here: for staff it returns
 * every assignment in scope, not the caller's. The caller's own list is
 * `me.assignments`, which is the only correct source for the picker.
 *
 * Flow: login() -> token -> bootstrap(token):
 *   1. AuthAPI.me()                      -> setUser + setAssignments
 *   2. pick the persisted active assignment (or the first active one)
 *   3. ClassAPI.list() narrowed to the assignment's scope -> setClasses
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [assignments, setAssignments] = useState([])
  const [activeAssignmentId, setActiveAssignmentIdState] = useState(null)
  const [classes, setClasses] = useState([])
  const [allClasses, setAllClasses] = useState([])
  const [currentYear, setCurrentYear] = useState('')
  const [subscription, setSubscription] = useState(null)
  const [status, setStatus] = useState('loading') // loading | ready
  const [classReady, setClassReady] = useState(false)
  const bootstrapRef = useRef(false)

  /**
   * Which class ids may this login open under the given assignment?
   * null = every class (super_admin / abona). Derived from the active
   * assignment's class_id plus managed_class_ids on /auth/me.
   */
  const resolveMyClasses = useCallback((me, assignment) => {
    if (!me || !assignment) return null
    if (isSuperAdmin(me, assignment)) return null
    if (isAbona(me, assignment)) return null
    if (isGeneralAdmin(me, assignment)) return me.managed_class_ids || []
    // a single-class amin / servant / boy: his assignment carries one class_id
    return assignment.classId != null ? [assignment.classId] : []
  }, [])

  /** Loads /classes and narrows it to what the active assignment may open. */
  const syncClasses = useCallback(
    async (me, assignment) => {
      setClassReady(false)
      try {
        const [all, yearsInfo] = await Promise.all([
          ClassAPI.list(),
          ClassAPI.years().catch(() => null),
        ])
        let scoped = []
        if (!me || !assignment) {
          scoped = isSuperAdmin(me, null) ? all : []
        } else if (isSuperAdmin(me, assignment) || isAbona(me, assignment)) {
          scoped = all
        } else {
          const mine = resolveMyClasses(me, assignment) || []
          scoped = all.filter((c) => mine.includes(c.id))
        }
        // Class pickers on every page list the current year's classes only.
        // The current year is the one the admin pinned, else the newest year
        // with attendance, as returned by /classes/years.
        const activeYear = String(yearsInfo?.current_year || '').trim()
        setCurrentYear(activeYear)
        setAllClasses(scoped)
        const inYear = activeYear
          ? scoped.filter((c) => String(c.academic_year || '').trim() === activeYear)
          : scoped
        const visible = activeYear && inYear.length ? inYear : scoped
        setDirectoryAcademicYear(activeYear, visible.map((c) => c.id))
        setClasses(visible)
        return visible
      } catch {
        setClasses([])
        setAllClasses([])
        setCurrentYear('')
        setDirectoryAcademicYear('')
        return []
      } finally {
        setClassReady(true)
      }
    },
    [resolveMyClasses],
  )

  /**
   * Restore the session. `preferredAssignmentId` comes from localStorage at
   * call time (not from React state), so a restore never depends on a stale
   * closure over `activeAssignmentId`.
   */
  const bootstrap = useCallback(
    async (token, preferredAssignmentId = null) => {
      setToken(token)
      const me = await AuthAPI.me()
      setUser(me)
      // The sign-in check lives on /auth/me: the church's package, its expiry
      // and the note the banner shows.
      setSubscription(me.subscription ?? null)

      const list = (me.assignments || [])
        .map(normaliseAssignment)
        .filter((a) => a && a.id != null)
      setAssignments(list)

      const wanted = preferredAssignmentId ?? readStoredAssignmentId()
      const active =
        list.find((a) => String(a.id) === String(wanted)) ||
        list.find((a) => a.isActive) ||
        list[0] ||
        null
      setActiveAssignmentIdState(active ? active.id : null)
      if (active) setAssignmentId(active.id)
      else clearAssignmentId()

      await syncClasses(me, active)
      return { user: me, assignments: list, activeAssignment: active }
    },
    [syncClasses],
  )

  /**
   * A subscription belongs to the phone, not to the login: signing in here
   * re-registers whichever browser this is under the account now using it.
   */
  useEffect(() => {
    if (user) syncPush().catch(() => {})
  }, [user])

  /** The push service rotated our subscription while the app was open. */
  useEffect(() => listenForResubscribe(), [])

  /** Restore an existing session on first mount. */
  useEffect(() => {
    if (bootstrapRef.current) return
    bootstrapRef.current = true
    const token = getToken()
    if (!token) {
      setStatus('ready')
      return
    }
    bootstrap(token, readStoredAssignmentId())
      .catch(() => {
        clearToken()
        clearAssignmentId()
      })
      .finally(() => setStatus('ready'))
  }, [bootstrap])

  // A 401 from anywhere in the app ends the session exactly once.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null)
      setAssignments([])
      setActiveAssignmentIdState(null)
      setClasses([])
      setAllClasses([])
      setCurrentYear('')
      setDirectoryAcademicYear('')
      setClassReady(false)
      setSubscription(null)
    })
    return () => setUnauthorizedHandler(null)
  }, [])

  const login = useCallback(
    async (identifier, password) => {
      const { access_token } = await AuthAPI.login(identifier, password)
      clearAssignmentId()
      return bootstrap(access_token, null)
    },
    [bootstrap],
  )

  /** The signup screen already holds a token - open the session with it. */
  const loginWithToken = useCallback(
    async (access_token) => bootstrap(access_token, null),
    [bootstrap],
  )

  const logout = useCallback(() => {
    clearToken()
    clearAssignmentId()
    setUser(null)
    setAssignments([])
    setActiveAssignmentIdState(null)
    setClasses([])
    setAllClasses([])
    setCurrentYear('')
    setDirectoryAcademicYear('')
    setClassReady(false)
    setSubscription(null)
  }, [])

  const activeAssignment = useMemo(
    () =>
      assignments.find((a) => String(a.id) === String(activeAssignmentId)) ||
      assignments.find((a) => a.isActive) ||
      assignments[0] ||
      null,
    [assignments, activeAssignmentId],
  )

  /** Switch the assignment the app acts as, and re-narrow the class list. */
  const setActiveAssignment = useCallback(
    (nextId) => {
      const next = assignments.find((a) => String(a.id) === String(nextId)) || null
      setActiveAssignmentIdState(next ? next.id : null)
      if (next) setAssignmentId(next.id)
      else clearAssignmentId()
      syncClasses(user, next).catch(() => {})
    },
    [assignments, user, syncClasses],
  )

  const refreshClasses = useCallback(
    () => syncClasses(user, activeAssignment),
    [syncClasses, user, activeAssignment],
  )

  const refreshUser = useCallback(async () => {
    try {
      const me = await AuthAPI.me()
      setUser(me)
      setSubscription(me.subscription ?? null)
      const list = (me.assignments || [])
        .map(normaliseAssignment)
        .filter((a) => a && a.id != null)
      setAssignments(list)
      return me
    } catch {
      return null
    }
  }, [])

  const value = useMemo(() => {
    const classMap = new Map(classes.map((c) => [c.id, c]))
    const role = activeAssignment?.roleName || user?.role
    const manager = [ROLES.ADMIN, ROLES.GENERAL_ADMIN, ROLES.ABONA, ROLES.SUPER_ADMIN].includes(role)
    const planFeatures = subscription?.plan
      ? new Set((subscription.features || []).filter((f) => f.enabled).map((f) => f.key))
      : null
    /**
     * Is this plan feature on? No plan (or the platform owner) means yes -
     * an existing church must never lose a screen because billing is unset.
     */
    const hasFeature = (key) => {
      if (!key) return true
      if (role === ROLES.SUPER_ADMIN) return true
      if (!planFeatures) return true
      return planFeatures.has(key)
    }
    const activeRoles = assignments.filter((a) => a.isActive).map((a) => a.roleName)
    const activeOf = (roleName) =>
      assignments.find((a) => a.isActive && a.roleName === roleName)?.id ?? null
    return {
      user,
      /** The church's SaaS subscription snapshot (null for the owner). */
      subscription,
      hasFeature,
      features: planFeatures ? [...planFeatures] : [],
      // The active assignment is authoritative: `users.person_id` can lag
      // behind after a person is re-created, which makes /persons/{id} 404.
      personId:
        activeAssignment?.personId ?? user?.person_id ?? user?.personId ?? null,
      assignments,
      activeAssignment,
      setActiveAssignment,
      classes,
      /** Every scoped class across all years (management pages only). */
      allClasses,
      /** The effective current class year (pinned, else latest attendance). */
      currentYear,
      classReady,
      ready: status === 'ready',
      isAuthenticated: Boolean(user),
      login,
      loginWithToken,
      logout,
      refreshClasses,
      refreshUser,
      classOf: (id) => classMap.get(Number(id)),
      // A servant may live outside every class (future stage amin /
      // church-wide role) - his row then carries ``class_id: null``.
      classLabel: (id) =>
        id == null || id === ''
          ? 'بدون فصل'
          : classMap.get(Number(id))?.name || `صف ${id}`,
      canAccess: (id) => classMap.has(Number(id)),
      // role helpers, so screens never touch role strings
      isManager: manager,
      isSuperAdmin: role === ROLES.SUPER_ADMIN,
      isGeneralAdmin: role === ROLES.GENERAL_ADMIN,
      /** Worth showing a class picker: an amin whose reach holds several classes. */
      canPickClass: manager && classes.length > 1,
      /** What "no class chosen" is called for this login — the church's classes or his own. */
      allClassesLabel: role === ROLES.SUPER_ADMIN ? 'كل الفصول' : 'فصولي',
      isServant: role === ROLES.TEACHER,
      isBoy: role === ROLES.USER,
      /** Permissions bound to the active assignment (new screens use this). */
      can: makeCan(user, activeAssignment),
      /** Backward-compatible permissions (old screens: can.writeDirectory(user)). */
      canLegacy: can,
      /** The distinct roles this person holds across his active assignments. */
      availableRoles: [...new Set(activeRoles.filter(Boolean))],
      /** Class ids reachable through the active assignment (null = all). */
      accessibleClassIds: resolveMyClasses(user, activeAssignment),
      /** The church the active assignment belongs to (or the legacy church_id). */
      currentChurch: activeAssignment?.churchId ?? user?.church_id,
      /** The class of the active assignment (or null). */
      currentClass: activeAssignment?.classId ?? null,
      /** The active assignment's role key (or legacy fallback). */
      currentRole: role,
      /**
       * The caller's own assignment id for the role a screen needs. A person
       * may hold several assignments, so these ignore the active picker and
       * resolve the first active row of that role.
       */
      myTeacherAssignmentId:
        (role === ROLES.TEACHER || role === ROLES.ADMIN ? activeAssignment?.id : null) ??
        activeOf(ROLES.TEACHER) ??
        activeOf(ROLES.ADMIN) ??
        null,
      myBoyAssignmentId:
        (role === ROLES.USER ? activeAssignment?.id : null) ??
        activeOf(ROLES.USER) ??
        null,
    }
  }, [
    user,
    assignments,
    activeAssignment,
    classes,
    allClasses,
    currentYear,
    classReady,
    subscription,
    status,
    login,
    loginWithToken,
    logout,
    refreshClasses,
    refreshUser,
    setActiveAssignment,
    resolveMyClasses,
  ])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

function readStoredAssignmentId() {
  try {
    return localStorage.getItem(ASSIGNMENT_STORAGE_KEY)
  } catch {
    return null
  }
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
