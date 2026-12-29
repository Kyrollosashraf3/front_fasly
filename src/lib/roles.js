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
  ASSISTANT: 'assistant',
  INVENTORY_ASSISTANT: 'inventory_assistant',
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
  7: ROLES.ASSISTANT,
  8: ROLES.INVENTORY_ASSISTANT,
}

/**
 * The role names the API stores (`person_roles.name`) are the seed labels
 * (`BOY`, `TEACHER`, ...), while the UI keys are lowercase and call a boy
 * `user`. Fold both spellings onto the same canonical key.
 */
const ROLE_ALIASES = {
  boy: ROLES.USER,
  // The seed still spells the assistant role «ASSEST» in a few places, and
  // older rows may carry the enum value «assistant»; both are one role.
  assest: ROLES.ASSISTANT,
  inventory: ROLES.INVENTORY_ASSISTANT,
}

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
  assistant: 'سكرتارية',
  inventory_assistant: 'خادم وسائل الإيضاح',
}

export const ROLE_BADGE_KIND = {
  super_admin: 'gold',
  general_admin: 'navy',
  admin: 'navy',
  teacher: 'blue',
  user: 'green',
  assistant: 'gold',
  inventory_assistant: 'blue',
}

/** Options for the account form — the top two are only offered to a super_admin. */
export const ROLE_OPTIONS = [
  { value: ROLES.USER, label: 'ولد (حسابه وحده)' },
  { value: ROLES.TEACHER, label: 'خادم (مجموعته)' },
  { value: ROLES.ADMIN, label: 'أمين فصل (فصله)' },
  { value: ROLES.GENERAL_ADMIN, label: 'أمين مرحلة (خادم + مجموعة فصول)' },
  { value: ROLES.SUPER_ADMIN, label: 'أدمن عام (كل الفصول)' },
  { value: 'abona', label: 'أبونا الكنيسة (كل فصول الكنيسة)' },
  { value: ROLES.ASSISTANT, label: 'سكرتارية (مواعيد الاعتراف)' },
  { value: ROLES.INVENTORY_ASSISTANT, label: 'خادم وسائل الإيضاح (المخزن)' },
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
  // The secretary and the teaching-aids keeper have their own module each; the
  // boys sheet, the groups, the teams and the performance sheets are the class
  // staff's work. The church father reads reports and the confessions, he does
  // not fill attendance sheets, and he wants an overview of trips and
  // competitions rather than their management screens.
  const focused = role === ROLES.ASSISTANT || role === ROLES.INVENTORY_ASSISTANT
  const abona = role === ROLES.ABONA
  const staffWork = !focused && !abona

  return {
    /** Read/write the boys & servants directory, classes and accounts. */
    writeDirectory: () => manager,

    /** Add or edit a boy's file. Class staff only; a boy cannot. */
    writeBoys: () => role !== ROLES.USER && staffWork,

    /** Edit photo notes and delete a person's photos — staff and above. */
    managePhotos: () => role !== ROLES.USER && !focused,

    /** Edit one boy's file. Class staff only. */
    editBoys: () => role !== ROLES.USER && staffWork,

    /** Create/rename/delete a class — only a class amin or the church-wide amin. */
    manageClasses: () => CLASS_KEEPERS.includes(role),

    /** Fill the Friday attendance sheet. */
    writeAttendance: () => role !== ROLES.USER && staffWork,

    /** Log a weekly follow-up contact. أبونا بيفتقد من نفس صفحة الخادم. */
    writeFollowUp: () => role !== ROLES.USER && (staffWork || role === ROLES.ABONA),

    /** The weekly servant check sheet. */
    writeChecks: () => role !== ROLES.USER && staffWork,

    /** See the servant check sheet at all. */
    seeChecks: () => role !== ROLES.USER && staffWork,

    /** Assign boys to servant groups. */
    writeGroups: () => manager && staffWork,

    /** See the servants directory at all (a boy never does). */
    seeServants: () => role !== ROLES.USER && !focused,

    /** See the groups page. */
    seeGroups: () => role !== ROLES.USER && staffWork,

    /** See the class teams. */
    seeTeams: () => role !== ROLES.USER && staffWork,

    /** Create/rename/delete a team and move people in and out of it. */
    writeTeams: () => manager && staffWork,

    /** The "اكشفلي" random-picker page. */
    seeReveal: () => role !== ROLES.USER && staffWork,

    /** Boys performance dashboard — staff who follow the boys. */
    seeBoysDashboard: () => role !== ROLES.USER && !focused,

    /** Servants performance dashboard — managers only. */
    seeTeachersDashboard: () => manager && !focused,

    /** Follow-up performance dashboard — staff who follow the boys. */
    seeFollowUpPerformance: () => role !== ROLES.USER && !focused,

    /** Both performance dashboards (sidebar/shortcuts). */
    seeDashboards: () => manager && !focused,

    /** The birthdays module — staff only. */
    seeBirthdays: () => role !== ROLES.USER && !focused,

    /** The account administration table (profile page). */
    manageAccounts: () => manager,

    /** See the trips module: class staff work in it, the father reads it. */
    seeTrips: () => role !== ROLES.USER && !focused,

    /** Create/edit/retire trips (class subscriptions). */
    manageTrips: () => role !== ROLES.USER && staffWork,

    /** Church-wide servant trips are limited to managers. */
    manageServantTrips: () => manager && staffWork,

    /** Open the competitions module at all (a boy never does). */
    seeTasks: () => role !== ROLES.USER && !focused,

    /** Open/close and edit a competition — the class amin or the general amin. */
    manageTasks: () => manager && staffWork,

    /** Register a boy's recitation and tick the طايو he collected. */
    writeRecitations: () => role !== ROLES.USER && staffWork,

    /** Open the tokens page (wallets, team tokens, class limit). */
    seeTokens: () => role !== ROLES.USER && !focused,

    /** Send / charge / deduct tokens for boys and teams. */
    writeTokens: () => role !== ROLES.USER && staffWork,

    /** Set each class's yearly token limit — stage amin, abona, owner. */
    setTokenBudget: () =>
      [ROLES.GENERAL_ADMIN, ROLES.ABONA, ROLES.SUPER_ADMIN].includes(role),

    /** Send a notification to the servants' phones. */
    sendNotifications: () => manager && !focused,

    /** Grant the super_admin or general_admin role, or hand out a class group. */
    grantSuperAdmin: () => role === ROLES.SUPER_ADMIN,

    /* --------------------------------------------------------------- visits */
    /** Any signed-in account may ask for a confession appointment. */
    bookVisit: () => true,

    /** Fathers' appointment windows — the father himself, the secretary, owner. */
    manageVisitSlots: () =>
      [ROLES.ABONA, ROLES.ASSISTANT, ROLES.SUPER_ADMIN].includes(role),

    /** Accept / reject / reschedule a booking request. */
    respondVisitReq: () =>
      [ROLES.ABONA, ROLES.ASSISTANT, ROLES.SUPER_ADMIN].includes(role),

    /** Write the confession itself and read its note — the father only. */
    recordVisits: () => role === ROLES.ABONA,

    /** Attendance overview across people. */
    seeVisitOverview: () =>
      [ROLES.ABONA, ROLES.ASSISTANT, ROLES.SUPER_ADMIN].includes(role),

    /* ------------------------------------------------------------ inventory */
    /** The teaching-aids module — its keeper, the platform owner, and the
     *  class staff who order from it. The secretary and the father do not. */
    seeInventory: () =>
      role !== ROLES.USER && !abona && role !== ROLES.ASSISTANT,

    /** Ask the storekeeper for items. */
    requestInventory: () =>
      role !== ROLES.USER && !abona && role !== ROLES.ASSISTANT,

    /** Run the store: items, requests, issues, returns, movements. */
    manageInventory: () =>
      [ROLES.INVENTORY_ASSISTANT, ROLES.SUPER_ADMIN].includes(role),

    /* -------------------------------------------------------------- lessons */
    /** Read the lessons library and the stages overview. */
    seeLessons: () =>
      [ROLES.GENERAL_ADMIN, ROLES.SUPER_ADMIN, ROLES.ABONA].includes(role),

    /** Create/edit lessons and distribute them to classes. */
    writeLessons: () => [ROLES.GENERAL_ADMIN, ROLES.SUPER_ADMIN].includes(role),

    /** Open a class plan. */
    seePlan: () =>
      [ROLES.ADMIN, ROLES.GENERAL_ADMIN, ROLES.SUPER_ADMIN, ROLES.ABONA].includes(role),

    /** Edit a plan: skip, reorder, reschedule, assign servants, add a one-off. */
    writePlan: () =>
      [ROLES.ADMIN, ROLES.GENERAL_ADMIN, ROLES.SUPER_ADMIN].includes(role),

    /** The servant's own tasks — class staff, not the focused roles. */
    seeMyMissions: () => role !== ROLES.USER && !focused,

    /* ------------------------------------------------------------ references */
    /** Read the «مراجع» library: folders visible to your class group. */
    seeReferences: () => true,

    /** Create/edit folders and upload files — class amin / stage amin / owner. */
    writeReferences: () =>
      [ROLES.ADMIN, ROLES.GENERAL_ADMIN, ROLES.SUPER_ADMIN].includes(role),

    /* ------------------------------------------------------------ promotion */
    /** Annual promotion — abona, stage amin or platform owner. */
    runPromotions: () =>
      [ROLES.ABONA, ROLES.GENERAL_ADMIN, ROLES.SUPER_ADMIN].includes(role),
  }
}

/**
 * Backward-compatible `can` object used by existing call sites as
 * `can.writeDirectory(user)`. It resolves the active assignment from the user
 * object itself, so screens that have not yet been migrated keep working.
 */
const CAPABILITIES = Object.keys(makeCan(null, null))

/**
 * The same rules, in the legacy `(user)` shape: each entry resolves the
 * caller's active assignment itself, so both call styles can never disagree.
 */
export const can = Object.fromEntries(
  CAPABILITIES.map((name) => [name, (user) => makeCan(user)[name]()]),
)
