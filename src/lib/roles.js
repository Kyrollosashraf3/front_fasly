/**
 * roles.js — the permission matrix in one place (assignment-aware).
 *
 * The backend enforces all of this; these helpers only decide what the UI shows.
 *
 * A person may hold several assignments (e.g. ADMIN in one class and TEACHER
 * in another), so permissions are resolved against the *active assignment*
 * carried on the user object (`user.activeAssignment`), falling back to the
 * legacy `user.role` when no assignment is selected.
 *
 * Every `can.*` helper keeps its old `(user)` signature so existing call sites
 * keep working — they now read the effective role from `user.activeAssignment`
 * instead of a single flat `user.role`.
 */

export const ROLES = {
  USER: 'user',
  TEACHER: 'teacher',
  ADMIN: 'admin',
  GENERAL_ADMIN: 'general_admin',
  ABONA: 'abona',
  SUPER_ADMIN: 'super_admin',
}

/**
 * Assignment role ids, as seeded by the backend. Used to label assignments and
 * to create the right role when the directory asks for one.
 */
export const ROLE_NAMES = {
  1: ROLES.USER,
  2: ROLES.TEACHER,
  3: ROLES.ADMIN,
  4: ROLES.GENERAL_ADMIN,
  5: ROLES.ABONA,
  6: ROLES.SUPER_ADMIN,
}

/**
 * The role names the API stores (`person_roles.name`) are the seed labels
 * (`BOY`, `TEACHER`, ...), while the UI keys are lowercase and call a boy
 * `user`. Fold both spellings onto the same canonical key.
 */
const ROLE_ALIASES = { boy: ROLES.USER }

export function canonicalRoleName(name) {
  const key = String(name ?? '').trim().toLowerCase()
  return ROLE_ALIASES[key] ?? key
}

/** The assignment roles that count as a "servant" (group teacher) row. */
export const SERVANT_ROLE_NAMES = [ROLES.TEACHER, ROLES.ADMIN]

export const MANAGER_ROLES = [ROLES.ADMIN, ROLES.GENERAL_ADMIN, ROLES.ABONA, ROLES.SUPER_ADMIN]

/** The roles that own/create a class — a stage amin is handed his, he does not add any. */
export const CLASS_KEEPERS = [ROLES.ADMIN, ROLES.ABONA, ROLES.SUPER_ADMIN]

export const ROLE_LABELS = {
  super_admin: 'أدمن عام',
  general_admin: 'أمين مرحلة',
  abona: 'أبونا الكنيسة',
  admin: 'أمين فصل',
  teacher: 'خادم',
  user: 'ولد',
}

export const ROLE_BADGE_KIND = {
  super_admin: 'gold',
  general_admin: 'navy',
  admin: 'navy',
  teacher: 'blue',
  user: 'green',
}

/** Options for the account form — the top two are only offered to a super_admin. */
export const ROLE_OPTIONS = [
  { value: ROLES.USER, label: 'ولد (حسابه وحده)' },
  { value: ROLES.TEACHER, label: 'خادم (مجموعته)' },
  { value: ROLES.ADMIN, label: 'أمين فصل (فصله)' },
  { value: ROLES.GENERAL_ADMIN, label: 'أمين مرحلة (خادم + مجموعة فصول)' },
  { value: ROLES.SUPER_ADMIN, label: 'أدمن عام (كل الفصول)' },
  { value: 'abona', label: 'أبونا الكنيسة (كل فصول الكنيسة)' },
]

/** The roles only the platform owner may hand out. */
export const SUPER_ONLY_ROLES = [ROLES.SUPER_ADMIN, ROLES.GENERAL_ADMIN]

/**
 * Resolve the effective role for a user.
 * Precedence:
 *   1. user.activeAssignment?.role?.name   (the selected assignment context)
 *   2. user.assignment_roles?.[0]          (first active assignment role)
 *   3. user.role                            (legacy single-role column)
 * Returns lowercase role key or undefined.
 */
export function effectiveRole(user, assignment) {
  const asg = assignment ?? user?.activeAssignment
  if (asg?.roleName) return canonicalRoleName(asg.roleName)
  if (asg?.role?.name) return canonicalRoleName(asg.role.name)
  if (user?.assignment_roles?.length) return canonicalRoleName(user.assignment_roles[0])
  return canonicalRoleName(user?.role)
}

/** The role name of the active assignment (or legacy fallback). */
export function roleOf(user, assignment) {
  return effectiveRole(user, assignment)
}

export function isManager(user, assignment) {
  return MANAGER_ROLES.includes(effectiveRole(user, assignment))
}

export function isSuperAdmin(user, assignment) {
  return effectiveRole(user, assignment) === ROLES.SUPER_ADMIN
}

export function isGeneralAdmin(user, assignment) {
  return effectiveRole(user, assignment) === ROLES.GENERAL_ADMIN
}

export function isAbona(user, assignment) {
  return effectiveRole(user, assignment) === ROLES.ABONA
}

export function isServant(user, assignment) {
  return effectiveRole(user, assignment) === ROLES.TEACHER
}

export function isBoy(user, assignment) {
  return effectiveRole(user, assignment) === ROLES.USER
}
/**
 * Build a `can` permissions object bound to a user + active assignment.
 *
 *   const can = makeCan(user, currentAssignment)
 *   can.writeDirectory()
 *
 * If `assignment` is omitted, `user.activeAssignment` is used.
 */
export function makeCan(user, assignment) {
  const asg = assignment ?? user?.activeAssignment
  const role = effectiveRole(user, asg)
  const manager = MANAGER_ROLES.includes(role)

  return {
    /** Read/write the boys & servants directory, classes and accounts. */
    writeDirectory: () => manager,

    /** Add or edit a boy's file. Any staff member may; a boy cannot. */
    writeBoys: () => role !== ROLES.USER,

    /** Edit one boy's file. Any non-boy login may. */
    editBoys: () => role !== ROLES.USER,

    /** Create/rename/delete a class — only a class amin or the church-wide amin. */
    manageClasses: () => CLASS_KEEPERS.includes(role),

    /** Fill the Friday attendance sheet. */
    writeAttendance: () => role !== ROLES.USER,

    /** Log a weekly follow-up contact. */
    writeFollowUp: () => role !== ROLES.USER,

    /** The weekly servant check sheet. */
    writeChecks: () => role !== ROLES.USER,

    /** See the servant check sheet at all. */
    seeChecks: () => role !== ROLES.USER,

    /** Assign boys to servant groups. */
    writeGroups: () => manager,

    /** See the servants directory at all (a boy never does). */
    seeServants: () => role !== ROLES.USER,

    /** See the groups page. */
    seeGroups: () => role !== ROLES.USER,

    /** See the class teams. */
    seeTeams: () => role !== ROLES.USER,

    /** Create/rename/delete a team and move people in and out of it. */
    writeTeams: () => manager,

    /** The "اكشفلي" random-picker page. */
    seeReveal: () => role !== ROLES.USER,

    /** Boys performance dashboard — any staff member (not a boy). */
    seeBoysDashboard: () => role !== ROLES.USER,

    /** Servants performance dashboard — managers only. */
    seeTeachersDashboard: () => manager,

    /** Follow-up performance dashboard — any staff member. */
    seeFollowUpPerformance: () => role !== ROLES.USER,

    /** Both performance dashboards (sidebar/shortcuts). */
    seeDashboards: () => manager,

    /** The birthdays module — staff only. */
    seeBirthdays: () => role !== ROLES.USER,

    /** The account administration table (profile page). */
    manageAccounts: () => manager,

    /** Create/edit/retire trips (class subscriptions). */
    manageTrips: () => role !== ROLES.USER,

    /** Church-wide servant trips are limited to managers. */
    manageServantTrips: () => manager,

    /** Open the competitions module at all (a boy never does). */
    seeTasks: () => role !== ROLES.USER,

    /** Open/close and edit a competition — the class amin or the general amin. */
    manageTasks: () => manager,

    /** Register a boy's recitation and tick the طايو he collected. */
    writeRecitations: () => role !== ROLES.USER,

    /** Send a notification to the servants' phones. */
    sendNotifications: () => manager,

    /** Grant the super_admin or general_admin role, or hand out a class group. */
    grantSuperAdmin: () => role === ROLES.SUPER_ADMIN,
  }
}

/**
 * Backward-compatible `can` object used by existing call sites as
 * `can.writeDirectory(user)`. It resolves the active assignment from the user
 * object itself, so screens that have not yet been migrated keep working.
 */
export const can = {
  writeDirectory: (user) => isManager(user),
  writeBoys: (user) => roleOf(user) !== ROLES.USER,
  editBoys: (user) => roleOf(user) !== ROLES.USER,
  manageClasses: (user) => CLASS_KEEPERS.includes(roleOf(user)),
  writeAttendance: (user) => roleOf(user) !== ROLES.USER,
  writeFollowUp: (user) => roleOf(user) !== ROLES.USER,
  writeChecks: (user) => roleOf(user) !== ROLES.USER,
  seeChecks: (user) => roleOf(user) !== ROLES.USER,
  writeGroups: (user) => isManager(user),
  seeServants: (user) => roleOf(user) !== ROLES.USER,
  seeGroups: (user) => roleOf(user) !== ROLES.USER,
  seeTeams: (user) => roleOf(user) !== ROLES.USER,
  writeTeams: (user) => isManager(user),
  seeReveal: (user) => roleOf(user) !== ROLES.USER,
  seeBoysDashboard: (user) => roleOf(user) !== ROLES.USER,
  seeTeachersDashboard: (user) => isManager(user),
  seeFollowUpPerformance: (user) => roleOf(user) !== ROLES.USER,
  seeDashboards: (user) => isManager(user),
  seeBirthdays: (user) => roleOf(user) !== ROLES.USER,
  manageAccounts: (user) => isManager(user),
  manageTrips: (user) => roleOf(user) !== ROLES.USER,
  manageServantTrips: (user) => isManager(user),
  seeTasks: (user) => roleOf(user) !== ROLES.USER,
  manageTasks: (user) => isManager(user),
  writeRecitations: (user) => roleOf(user) !== ROLES.USER,
  sendNotifications: (user) => isManager(user),
  grantSuperAdmin: (user) => roleOf(user) === ROLES.SUPER_ADMIN,
}
