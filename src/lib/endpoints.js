/**
 * endpoints.js — thin, named wrappers around `api` grouped by domain.
 *
 * Screens import from here instead of hand-writing paths, so a route change
 * is a one-line edit and every call site reads like English.
 *
 * ---------------------------------------------------------------------------
 * THE ID RULE (person + assignment migration)
 * ---------------------------------------------------------------------------
 * Every "boy" or "servant" row a screen sees is a **user assignment**, and the
 * id it uses is an `assignmentId`. `personId` is only for `/persons/{id}`.
 *
 * The backend still names many wire fields `boy_id` / `teacher_id` /
 * `boy_name`; on the server those `*_id` values already ARE assignment ids.
 * This file is the *only* place that knows those wire names — it translates
 * them to `assignmentId` / `teacherAssignmentId` / `fullName` before anything
 * reaches a screen. Screens must never send or read the legacy names.
 */

import { api, download } from './api'
import {
  ROLE_IDS,
  buildDirectory,
  roleNamesFrom,
  toAssignment,
  toGroupBoard,
  toPerson,
  toPersonBody,
  toPersonPatch,
  toVisitFather,
  toVisitSlot,
  toVisitRequest,
  toVisit,
  toVisitOverview,
  toInvCategory,
  toInvItem,
  toInvLocation,
  toInvMovement,
  toInvRequest,
  toInvIssue,
  toInvOutstanding,
  toInvSummary,
  toImage,
  toReferenceFolder,
  toLesson,
  toLessonAssign,
  toLessonTypes,
  toMission,
  toMissionRow,
  toMyMission,
  toPlanItem,
  toPlanOverview,
  toAssignmentsAdded,
} from './adapters'
import { canonicalRoleName, ROLE_NAMES } from './roles'

/* ------------------------------------------------------------------ wire */
/**
 * Legacy wire keys, kept in one object with an explanatory comment so the
 * translation is auditable. These are *backend field names*, not app ids:
 * every `*_id` here carries an assignment id. Do not use them outside this
 * module.
 */
const WIRE = {
  boyAssignment: 'boy_id',
  teacherAssignment: 'teacher_id',
  boyAssignmentNew: 'boy_assignment_id',
  teacherAssignmentNew: 'teacher_assignment_id',
  boyName: 'boy_name',
  teacherName: 'teacher_name',
  assignment: 'user_assignment_id',
}

/**
 * A list endpoint that answered with something other than an array must never
 * crash a screen (`.map is not a function`): it degrades to an empty list and
 * the panel shows its normal empty state.
 */
const asList = (value) => (Array.isArray(value) ? value : [])

/* ----------------------------------------------------------- role lookup */
let roleCache = null

async function roleNames() {
  if (roleCache) return roleCache
  try {
    roleCache = roleNamesFrom(await api.get('/roles'))
  } catch {
    roleCache = { ...ROLE_NAMES }
  }
  return roleCache
}

export const invalidateRoles = () => {
  roleCache = null
}

/** The role id for a canonical role name (seed order is the fallback). */
export async function roleIdFor(name) {
  const map = await roleNames()
  const wanted = canonicalRoleName(name)
  for (const [id, value] of Object.entries(map)) {
    if (canonicalRoleName(value) === wanted) return Number(id)
  }
  return ROLE_IDS[wanted] ?? null
}

/* ------------------------------------------------------ directory loader */
let directoryPromise = null
let directoryAt = 0
const DIRECTORY_TTL = 1500
// The effective current academic year (set by AuthContext from /classes/years).
// Directory lists show only assignments whose class belongs to this year;
// church-wide roles (no class) always stay.
let directoryAcademicYear = ''
let directoryClassIds = null
let directoryScopeKey = ''

/** Drop the short-lived directory cache after any write. */
export function invalidateDirectory() {
  directoryPromise = null
  directoryAt = 0
}

/** Called when the effective current class year / visible classes change. */
export function setDirectoryAcademicYear(year, classIds = null) {
  const next = String(year || '').trim()
  const ids = Array.isArray(classIds) && classIds.length
    ? [...new Set(classIds.map(Number).filter(Number.isFinite))].sort((a, b) => a - b)
    : null
  const key = `${next}|${ids ? ids.join(',') : ''}`
  if (key === directoryScopeKey) return
  directoryScopeKey = key
  directoryAcademicYear = next
  directoryClassIds = ids ? new Set(ids) : null
  invalidateDirectory()
}

/** Does this assignment belong to the current academic year's classes? */
export function isCurrentYearRow(row, classById) {
  if (row?.classId == null) return true
  if (directoryClassIds && directoryClassIds.size) {
    return directoryClassIds.has(Number(row.classId))
  }
  if (!directoryAcademicYear) return true
  const klass = classById?.get?.(Number(row.classId))
  return String(klass?.academic_year || '').trim() === directoryAcademicYear
}

async function fetchDirectoryRaw() {
  const [persons, assignments, classes, groups] = await Promise.all([
    api.get('/persons'),
    api.get('/user-assignments'),
    api.get('/classes'),
    api.get('/groups').catch(() => null),
  ])
  return { persons, assignments, classes, groups }
}

/**
 * Persons + assignments + classes + groups, joined into canonical rows.
 * Cached for a moment so one screen that reads boys then servants does not
 * fire eight requests; every mutation calls `invalidateDirectory()`.
 */
export async function loadDirectory({ force = false } = {}) {
  if (!force && directoryPromise && Date.now() - directoryAt < DIRECTORY_TTL) {
    return directoryPromise
  }
  directoryAt = Date.now()
  directoryPromise = fetchDirectoryRaw()
    .then((raw) => buildDirectory(raw))
    .catch((err) => {
      directoryPromise = null
      throw err
    })
  return directoryPromise
}

const byName = (a, b) =>
  String(a.fullName || '').localeCompare(String(b.fullName || ''), 'ar')

export const DirectoryAPI = {
  /** Every active row of the current academic year the login may see. */
  all: async () => {
    const dir = await loadDirectory()
    return dir.rows
      .filter((row) => row.isActive && isCurrentYearRow(row, dir.classById))
      .sort(byName)
  },

  /** Active BOY assignments. */
  boys: async (params = {}) => {
    const rows = (await DirectoryAPI.all()).filter((row) => row.roleName === 'user')
    const classId = params.classId ?? params.class_id
    if (classId) {
      const wanted = String(classId)
      return rows.filter((row) => String(row.classId) === wanted)
    }
    return rows
  },

  /** Active servant rows: TEACHER and ADMIN assignments. */
  teachers: async (params = {}) => {
    const rows = (await DirectoryAPI.all()).filter((row) =>
      ['teacher', 'admin'].includes(row.roleName),
    )
    const classId = params.classId ?? params.class_id
    if (classId) {
      const wanted = String(classId)
      return rows.filter((row) => String(row.classId) === wanted)
    }
    return rows
  },

  byAssignment: async (assignmentId) => {
    const dir = await loadDirectory()
    return dir.byAssignment.get(Number(assignmentId)) || null
  },

  /** The shared persons list, for the "search before create" step. */
  persons: async () => {
    const dir = await loadDirectory()
    return [...dir.personById.values()]
  },
}

/* ------------------------------------------------------------------ auth */
export const AuthAPI = {
  login: (identifier, password) => api.login(identifier, password),
  me: () => api.get('/auth/me'),
  users: () => api.get('/auth/users'),

  updateUser: (id, body) => api.patch(`/auth/users/${id}`, body),
  deleteUser: (id) => api.del(`/auth/users/${id}`),
  /** Register a login: phone + role + whoever it is attached to. */
  createUser: (body) => api.post('/auth/users', body),
  /** The classes a stage amin answers for - the whole list, every time. */
  setUserClasses: (id, classIds) =>
    api.put(`/auth/users/${id}/classes`, { class_ids: classIds }),
  /** Does this phone belong to an account that still needs a password? */
  signupCheck: (phone) => api.post('/auth/signup/check', { phone }),
  /** Set the password of a phone-registered account. Returns a Token. */
  signup: (body) => api.post('/auth/signup', body),
}

/* -------------------------------------------------------------- persons */
export const PersonAPI = {
  /** Canonical person rows. */
  list: async () => (await api.get('/persons')).map(toPerson).filter(Boolean),
  /** Compact picker rows: `{ personId, fullName, phone, gender, roles, classIds }`. */
  directory: async () => {
    const rows = await api.get('/persons/directory')
    return (rows || []).map((row) => ({
      personId: row.id,
      churchId: row.church_id,
      fullName: row.full_name ?? '',
      phone: row.phone ?? '',
      gender: row.gender ?? '',
      roles: row.roles || [],
      classIds: row.class_ids || [],
      latestImageId: row.latest_image_id ?? null,
      latestImageUrl: row.latest_image_url ?? '',
      latestImageNote: row.latest_image_note ?? '',
    }))
  },
  get: async (personId, options) =>
    toPerson(await api.get(`/persons/${personId}`, undefined, options)),
  /** `churchId` only matters for the platform owner picking a tenant. */
  create: async (person) =>
    toPerson(
      await api.post('/persons', {
        ...toPersonBody(person),
        church_id: person.churchId ?? undefined,
      }),
    ),
  update: async (personId, person) => {
    const saved = toPerson(await api.patch(`/persons/${personId}`, toPersonPatch(person)))
    invalidateDirectory()
    return saved
  },
  remove: async (personId) => {
    const result = await api.del(`/persons/${personId}`)
    invalidateDirectory()
    return result
  },
  /** Full history (all assignments + records) or a summary, per role. */
  history: (personId, include = 'attendance,follow_ups,checks,tasks') =>
    api.get(`/persons/${personId}/history`, { include }),
}

/* --------------------------------------------------------- assignments */
export const AssignmentAPI = {
  /** All assignments in the login's scope (the directory source). */
  list: async () => (await api.get('/user-assignments')).map((row) => toAssignment(row)),
  get: async (assignmentId) =>
    toAssignment(await api.get(`/user-assignments/${assignmentId}`)),
  create: async (body) => {
    const saved = await api.post('/user-assignments', {
      person_id: body.personId,
      role_id: body.roleId,
      class_id: body.classId ?? null,
      church_id: body.churchId ?? null,
      service_year_id: body.serviceYearId ?? null,
      is_active: body.isActive ?? true,
    })
    invalidateDirectory()
    return toAssignment(saved)
  },
  update: async (assignmentId, body) => {
    const payload = {}
    if (body.classId !== undefined) payload.class_id = body.classId
    if (body.isActive !== undefined) payload.is_active = body.isActive
    if (body.endReason !== undefined) payload.end_reason = body.endReason
    if (body.roleId !== undefined) payload.role_id = body.roleId
    const saved = await api.patch(`/user-assignments/${assignmentId}`, payload)
    invalidateDirectory()
    return toAssignment(saved)
  },
  remove: async (assignmentId) => {
    const result = await api.del(`/user-assignments/${assignmentId}`)
    invalidateDirectory()
    return result
  },
}

/* ------------------------------------------------------- people import */
/**
 * The «الشعب» sheet: one row per human, with the role and class in the row.
 * `preview` never writes; `apply` sends the decisions the preview asked for
 * (ambiguous rows -> a person id or 'new').
 */
export const PersonImportAPI = {
  template: () => download('/persons/import/template', null, 'شعبي.xlsx'),
  preview: (file, options = {}) =>
    api.upload(`/persons/import${importQuery(options, true)}`, file),
  apply: (file, options = {}) =>
    api.upload(`/persons/import${importQuery(options, false)}`, file),
}

function importQuery({ defaultRole = '', defaultClassId = '', decisions = null } = {}, dryRun) {
  const search = new URLSearchParams()
  search.set('dry_run', dryRun ? 'true' : 'false')
  if (defaultRole) search.set('default_role', defaultRole)
  if (defaultClassId) search.set('default_class_id', String(defaultClassId))
  if (decisions && Object.keys(decisions).length) {
    search.set('decisions', JSON.stringify(decisions))
  }
  return `?${search.toString()}`
}

/* ----------------------------------------------------------------- roles */
export const RoleAPI = {
  list: async () => asList(await api.get('/roles')),
}

/* --------------------------------------------------------------- classes */
export const ClassAPI = {
  list: async () => asList(await api.get('/classes')),
  get: (id) => api.get(`/classes/${id}`),
  create: (body) => api.post('/classes', body),
  update: (id, body) => api.patch(`/classes/${id}`, body),
  remove: (id) => api.del(`/classes/${id}`),
  /** السنوات الدراسية المتاحة + السنة الحالية الافتراضية. */
  years: () => api.get('/classes/years'),
  /** سوبر أدمن يثبّت السنة الحالية للتطبيق كله. */
  setCurrentYear: (academicYear) =>
    api.put('/classes/current-year', { academic_year: academicYear }),
}

/* ------------------------------------------------- service years / promotion */
export const ServiceYearAPI = {
  list: async () => asList(await api.get('/service-years')),
  create: (body) => api.post('/service-years', body),
  update: (id, body) => api.patch(`/service-years/${id}`, body),
}

export const PromotionAPI = {
  preview: (body) => api.post('/promotions/preview', body),
  commit: (body) => api.post('/promotions/commit', body),
  closeServants: (body = {}) => api.post('/promotions/servants/close', body),
  batches: async (churchId) =>
    asList(
      await api.get('/promotions/batches', churchId ? { church_id: churchId } : undefined),
    ),
  /** السنوات الماضية اللي فيها سجلات أولاد. */
  pastYears: async () => asList(await api.get('/promotions/past-years')),
  pastYear: (yearId) => api.get(`/promotions/past-years/${yearId}`),
}

/* ------------------------------------------------- shared create / update */
/**
 * Create a person and the assignment that gives him a role.
 * `person` uses canonical keys; `roleName` is `'user'`, `'teacher'` …
 * A boy may be dropped straight into a servant's group.
 */
export async function createPersonWithAssignment({
  person,
  personId = null,
  roleName = 'user',
  classId = null,
  churchId = null,
  teacherAssignmentId = null,
}) {
  // Search-before-create: the form may already have found the person and only
  // needs the role assignment (a second role for the same human).
  const created = personId
    ? { id: personId }
    : await api.post('/persons', {
        ...toPersonBody(person),
        church_id: churchId ?? undefined,
      })
  const assignment = await AssignmentAPI.create({
    personId: created.id,
    roleId: await roleIdFor(roleName),
    classId,
    churchId: churchId ?? created.church_id ?? null,
  })

  if (roleName === 'user' && teacherAssignmentId) {
    await GroupAPI.assign(teacherAssignmentId, [assignment.assignmentId])
  }
  return { person: toPerson(created), assignment }
}

/**
 * Update a person's shared fields and/or his assignment (class / active state).
 * `teacherAssignmentId` is only sent by the boy form when the servant actually
 * changed, so a plain phone edit never reshuffles groups.
 */
export async function updatePersonWithAssignment(
  assignmentId,
  {
    person,
    classId,
    isActive,
    teacherAssignmentId,
    currentTeacherAssignmentId,
  } = {},
) {
  const assignment = await AssignmentAPI.get(assignmentId)
  if (person) await PersonAPI.update(assignment.personId, person)
  if (classId !== undefined || isActive !== undefined) {
    await AssignmentAPI.update(assignmentId, { classId, isActive })
  }
  if (teacherAssignmentId !== undefined) {
    if (teacherAssignmentId) {
      await GroupAPI.assign(teacherAssignmentId, [assignmentId])
    } else if (currentTeacherAssignmentId) {
      await GroupAPI.unassign([assignmentId])
    }
  }
  return AssignmentAPI.get(assignmentId)
}

/* ----------------------------------------------------- search duplicates */
/** Normalise a name for comparison (same rule as the old duplicate scan). */
const nameKey = (value) =>
  String(value || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()

const phoneKey = (value) =>
  String(value || '')
    .trim()
    .replace(/[^\d]/g, '')
    .replace(/^0020/, '0')
    .replace(/^20/, '0')

/**
 * Find people who likely are the person being added. There is no backend
 * duplicate endpoint, so this scans `/persons` client-side. Returns the same
 * clash shape the forms already render.
 */
export async function findPersonMatches({ fullName, phone, nationalId, roleName = 'user' } = {}) {
  const [people, directory] = await Promise.all([PersonAPI.list(), loadDirectory()])
  const wantedName = nameKey(fullName)
  const wantedPhone = phoneKey(phone)
  const wantedNational = String(nationalId || '').trim()

  const matches = []
  for (const person of people) {
    let score = 0
    let via = ''
    if (wantedNational && person.nationalId && wantedNational === person.nationalId) {
      score = 100
      via = 'national_id'
    } else if (wantedPhone && [person.phone, person.phone2].some((p) => phoneKey(p) === wantedPhone)) {
      score = 100
      via = 'phone'
    } else if (wantedName && nameKey(person.fullName) === wantedName) {
      score = 100
      via = 'same_name'
    } else if (wantedName.length > 6) {
      const existing = nameKey(person.fullName)
      if (existing.includes(wantedName) || wantedName.includes(existing)) {
        score = 80
        via = 'nested_name'
      }
    }
    if (score) {
      const roleRow = (directory.byPerson.get(person.personId) || []).find(
        (row) =>
          row.roleName === roleName &&
          row.isActive &&
          isCurrentYearRow(row, directory.classById),
      )
      matches.push({
        personId: person.personId,
        assignmentId: roleRow?.assignmentId ?? null,
        classId: roleRow?.classId ?? null,
        fullName: person.fullName,
        phone: person.phone,
        score,
        via,
      })
    }
  }
  matches.sort((a, b) => b.score - a.score)
  if (!matches.length) return null
  return {
    code: matches[0].score >= 100 ? 'person_name_taken' : 'person_name_similar',
    matches,
  }
}

/* ----------------------------------------------------------------- boys */
export const BoyAPI = {
  /** Active boy assignments, optionally narrowed to one class. */
  list: (params) => DirectoryAPI.boys(params),
  get: (assignmentId) => DirectoryAPI.byAssignment(assignmentId),

  /**
   * Add a boy. `person` carries the shared fields; `classId`,
   * `teacherAssignmentId` and `churchId` decide the assignment.
   */
  create: ({ person, personId, classId, teacherAssignmentId, churchId }) =>
    createPersonWithAssignment({
      person,
      personId,
      roleName: 'user',
      classId,
      churchId,
      teacherAssignmentId,
    }),

  update: (assignmentId, body) =>
    updatePersonWithAssignment(assignmentId, body),

  /** Personal data only (person row). Servants may use this. */
  updatePerson: (personId, person) => PersonAPI.update(personId, person),

  /** End the boy's assignment (keeps the person and his history). */
  endAssignment: (assignmentId) =>
    AssignmentAPI.update(assignmentId, { isActive: false }),

  /** Remove the shared person row entirely (server refuses if history exists). */
  deletePerson: (personId) => PersonAPI.remove(personId),

  /** Backwards-compatible name used by older screens — ends the assignment. */
  remove: (assignmentId) => BoyAPI.endAssignment(assignmentId),

  duplicates: (params = {}) =>
    findPersonMatches({
      fullName: params.full_name,
      phone: params.phone,
      nationalId: params.national_id,
    }),

  /**
   * The duplicate-names card. No backend scanner exists, so it groups the
   * visible boys client-side by an exact normalized name (the old screen's
   * fuzzy threshold is no longer available — see MIGRATION_MAP).
   */
  duplicateGroups: async ({ classId } = {}) => {
    const boys = await DirectoryAPI.boys({ classId })
    const byKey = new Map()
    for (const boy of boys) {
      const key = String(boy.fullName || '').trim().replace(/\s+/g, ' ').toLowerCase()
      if (!key) continue
      if (!byKey.has(key)) byKey.set(key, [])
      byKey.get(key).push(boy)
    }
    const groups = []
    for (const [key, members] of byKey) {
      if (members.length < 2) continue
      groups.push({
        key,
        score: 100,
        exact: true,
        via: 'same_name',
        same_class: new Set(members.map((m) => m.classId)).size === 1,
        members: members.map((m) => ({
          assignmentId: m.assignmentId,
          fullName: m.fullName,
          classId: m.classId,
          className: m.className,
          phone: m.phone,
          birthDate: m.birthDate,
          age: m.age ?? null,
          teacherName: m.teacherName,
          teacherAssignmentId: m.teacherAssignmentId,
        })),
      })
    }
    return { checked: boys.length, groups }
  },

  // No `/boys/import|template|export` route exists yet (see MIGRATION_MAP).
  import: () =>
    Promise.reject(new Error('استيراد الأولاد غير متاح على السيرفر بعد.')),
  template: () =>
    Promise.reject(new Error('نموذج إكسل للأولاد غير متاح على السيرفر بعد.')),
  export: () =>
    Promise.reject(new Error('تصدير الأولاد غير متاح على السيرفر بعد.')),
}

/* -------------------------------------------------------------- teachers */
export const TeacherAPI = {
  list: (params) => DirectoryAPI.teachers(params),
  get: (assignmentId) => DirectoryAPI.byAssignment(assignmentId),

  /** The logged-in servant's own row (his first servant assignment). */
  me: async () => {
    const rows = await DirectoryAPI.teachers()
    return rows[0] || null
  },

  /** `body` is the servant form itself (person fields + `classId`). */
  create: (body = {}) =>
    createPersonWithAssignment({
      person: body,
      personId: body.personId ?? null,
      roleName: 'teacher',
      classId: body.classId ?? null,
      churchId: body.churchId ?? null,
    }),

  update: (assignmentId, body = {}) =>
    updatePersonWithAssignment(assignmentId, {
      person: body,
      classId: body.classId,
      teacherAssignmentId: undefined,
    }),

  endAssignment: (assignmentId) =>
    AssignmentAPI.update(assignmentId, { isActive: false }),

  deletePerson: (personId) => PersonAPI.remove(personId),

  remove: (assignmentId) => TeacherAPI.endAssignment(assignmentId),

  import: () =>
    Promise.reject(new Error('استيراد الخدامين غير متاح على السيرفر بعد.')),
  template: () =>
    Promise.reject(new Error('نموذج إكسل للخدامين غير متاح على السيرفر بعد.')),
  export: () =>
    Promise.reject(new Error('تصدير الخدامين غير متاح على السيرفر بعد.')),
}

/* ------------------------------------------------------------ attendance */
const attendRow = (row) => ({
  ...row,
  assignmentId: row.user_assignment_id ?? row.assignmentId ?? null,
})

export const AttendAPI = {
  /** Filters accept both shapes: `{ classId, date }` and `{ class_id, action_date }`. */
  list: async ({ classId, date, class_id, action_date } = {}) => {
    const rows = await api.get('/attendance', {
      class_id: classId ?? class_id,
      action_date: date ?? action_date,
    })
    return (rows || []).map(attendRow)
  },
  /**
   * One call for the whole sheet; each line is an assignment id.
   * The two flags are TRUE or NULL - an unticked fact is not sent as ``false``,
   * and a boy with nothing ticked has no line at all.
   */
  saveBulk: ({ date, items }) =>
    api.post('/attendance/bulk', {
      date,
      items: (items || []).map((item) => ({
        [WIRE.assignment]: item.assignmentId,
        present: item.present ? true : null,
        liturgy: item.liturgy ? true : null,
        note: item.note || null,
      })),
    }),
  update: (recordId, body) => api.patch(`/attendance/${recordId}`, body),
  remove: (recordId) => api.del(`/attendance/${recordId}`),
}

/* ------------------------------------------------------------- follow-up */
const followRow = (row) => ({
  ...row,
  teacherAssignmentId: row.teacher_assignment_id ?? row.teacherAssignmentId ?? null,
  boyAssignmentId: row.boy_assignment_id ?? row.boyAssignmentId ?? null,
  subjectTeacherAssignmentId:
    row.subject_teacher_id ?? row.subjectTeacherAssignmentId ?? null,
})

export const FollowUpAPI = {
  /**
   * The backend still accepts `boy_id` / `teacher_id` query params; both are
   * assignment ids. We translate from the canonical names here.
   */
  list: async (params = {}) => {
    const rows = await api.get('/follow-ups', {
      class_id: params.classId,
      [WIRE.teacherAssignment]: params.teacherAssignmentId,
      [WIRE.boyAssignment]: params.boyAssignmentId,
      subject_teacher_id: params.subjectTeacherAssignmentId,
      subject_type: params.subjectType,
      team_id: params.teamId,
      action_date: params.date,
    })
    return (rows || []).map(followRow)
  },
  create: (body) =>
    api.post('/follow-ups', {
      [WIRE.teacherAssignmentNew]: body.teacherAssignmentId,
      [WIRE.boyAssignmentNew]: body.boyAssignmentId,
      subject_teacher_id: body.subjectTeacherAssignmentId,
      subject_type: body.subjectType,
      status: body.status,
      action_date: body.date ?? body.action_date,
      note: body.note,
    }),
  update: (recordId, body) => api.patch(`/follow-ups/${recordId}`, body),
  remove: (recordId) => api.del(`/follow-ups/${recordId}`),
}

/**
 * Servant follow-ups. `/teacher-follow-ups` does not exist; the same rows live
 * in `/follow-ups` with `subject_type=servant` and a servant assignment id in
 * `boy_assignment_id` (the followed-up person is a servant).
 */
export const TeacherFollowUpAPI = {
  list: (params = {}) => FollowUpAPI.list({ ...params, subjectType: 'servant' }),
  create: (body) =>
    FollowUpAPI.create({
      ...body,
      subjectType: 'servant',
      subjectTeacherAssignmentId: body.subjectTeacherAssignmentId ?? body.boyAssignmentId,
    }),
  update: FollowUpAPI.update,
  remove: FollowUpAPI.remove,
}

/* --------------------------------------------------------- servant checks */
const checkRow = (row) => ({
  ...row,
  teacherAssignmentId: row.teacher_assignment_id ?? row.teacher_id ?? null,
})

export const CheckAPI = {
  /** Filters accept both shapes: `{ classId, date }` and `{ class_id, action_date }`. */
  list: async ({ classId, date, class_id, action_date } = {}) => {
    const rows = await api.get('/teacher-checks', {
      class_id: classId ?? class_id,
      action_date: date ?? action_date,
    })
    return (rows || []).map(checkRow)
  },
  // Every flag is TRUE or NULL: only what the servant actually did is sent.
  create: (body) =>
    api.post('/teacher-checks', {
      [WIRE.teacherAssignment]: body.teacherAssignmentId,
      [WIRE.teacherAssignmentNew]: body.teacherAssignmentId,
      attend: body.attend ? true : null,
      prepare: body.prepare ? true : null,
      liturgy: body.liturgy ? true : null,
      follow: body.follow ? true : null,
      teachers_meeting: (body.teachers_meeting ?? body.teachersMeeting) ? true : null,
      date: body.date,
      note: body.note,
    }),
  saveBulk: ({ date, items }) =>
    api.post('/teacher-checks/bulk', {
      date,
      items: (items || []).map((item) => ({
        [WIRE.teacherAssignment]: item.teacherAssignmentId,
        [WIRE.teacherAssignmentNew]: item.teacherAssignmentId,
        attend: item.attend ? true : null,
        prepare: item.prepare ? true : null,
        liturgy: item.liturgy ? true : null,
        follow: item.follow ? true : null,
        // The sheet state uses snake_case (`teachers_meeting`); older callers
        // use camelCase. Reading only the camelCase key dropped the tick.
        teachers_meeting: (item.teachers_meeting ?? item.teachersMeeting) ? true : null,
        note: item.note || null,
      })),
    }),
  update: (recordId, body) => api.patch(`/teacher-checks/${recordId}`, body),
  remove: (recordId) => api.del(`/teacher-checks/${recordId}`),
}

/* ----------------------------------------------------------------- tasks */
export const TaskAPI = {
  list: (params) => api.get('/tasks', params),
  get: (id) => api.get(`/tasks/${id}`),
  create: (body) => api.post('/tasks', body),
  update: (id, body) => api.patch(`/tasks/${id}`, body),
  remove: (id) => api.del(`/tasks/${id}`),
}

/* --------------------------------------------------------- task values */
const taskValueRow = (row) => ({
  ...row,
  assignmentId: row.boy_assignment_id ?? row.boy_id ?? null,
  fullName: row.boy_name ?? '',
})

export const TaskValueAPI = {
  /** Filters accept both shapes: `{ taskId, classId }` and `{ task_id, class_id }`. */
  list: async (params = {}) => {
    const rows = await api.get('/task-values', {
      task_id: params.taskId ?? params.task_id,
      received: params.received,
      class_id: params.classId ?? params.class_id,
    })
    return (rows || []).map(taskValueRow)
  },
  get: async (id) => taskValueRow(await api.get(`/task-values/${id}`)),
  create: (body) =>
    api.post('/task-values', {
      task_id: body.taskId,
      [WIRE.boyAssignmentNew]: body.assignmentId,
      action_date: body.date,
      received: Boolean(body.received),
    }),
  /** The dues sheet: tick every طايو handed over, then save once. */
  saveBulk: (items) => api.patch('/task-values/bulk', { items }),
  update: (id, body) => api.patch(`/task-values/${id}`, body),
  remove: (id) => api.del(`/task-values/${id}`),
}

/* ------------------------------------------------------------ trip attendance */
const tripAttRow = (row) => ({
  ...row,
  assignmentId:
    row.boy_assignment_id ?? row.teacher_assignment_id ?? row.assignment_id ?? null,
  teacherAssignmentId: row.teacher_assignment_id ?? row.teacher_id ?? null,
  fullName: row.boy_name ?? row.teacher_name ?? row.person_name ?? '',
})

export const TripAttendanceAPI = {
  list: async ({ tripId } = {}) =>
    ((await api.get('/trip-attendance', { trip_id: tripId })) || []).map(tripAttRow),
  sheet: async (tripId) => {
    const sheet = await api.get(`/trip-attendance/sheet/${tripId}`)
    return {
      ...sheet,
      rows: (sheet.rows || []).map(tripAttRow),
    }
  },
  save: (tripId, items) =>
    api.post(`/trip-attendance/${tripId}/attendance`, {
      items: (items || []).map((item) => ({
        [WIRE.boyAssignmentNew]: item.assignmentId,
        [WIRE.teacherAssignmentNew]: item.teacherAssignmentId,
        attend_flag: Boolean(item.attendFlag),
      })),
    }),
  assign: (tripId, teacherAssignmentId, boyAssignmentIds) =>
    api.post(`/trip-attendance/${tripId}/assign`, {
      [WIRE.teacherAssignment]: teacherAssignmentId,
      boy_ids: boyAssignmentIds,
    }),
  unassign: (tripId, boyAssignmentIds) =>
    api.post(`/trip-attendance/${tripId}/unassign`, { boy_ids: boyAssignmentIds }),
  update: (rowId, body) => api.patch(`/trip-attendance/${rowId}`, body),
  remove: (rowId) => api.del(`/trip-attendance/${rowId}`),
}

/* ------------------------------------------------------------------ trips */
export const TripAPI = {
  list: (params) => api.get('/trips', params),
  get: (id) => api.get(`/trips/${id}`),
  create: (body) => api.post('/trips', body),
  update: (id, body) => api.patch(`/trips/${id}`, body),
  remove: (id) => api.del(`/trips/${id}`),
}

/**
 * Church-wide servant trips. The backend has no `/servant-trips` router: these
 * are ordinary trips with `target_type='teacher'`. Subscriptions use the same
 * `/subscriptions` rows; the canonical subject id is a teacher assignment.
 */
export const ServantTripAPI = {
  list: (params = {}) => TripAPI.list({ ...params, target_type: 'teacher' }),
  get: (tripId) => TripAPI.get(tripId),
  create: (body) => TripAPI.create({ ...body, target_type: 'teacher' }),
  update: (tripId, body) => TripAPI.update(tripId, body),
  remove: (tripId) => TripAPI.remove(tripId),
}

export const ServantTripSubscriptionAPI = {
  getForTrip: async (tripId) => {
    const rows = await SubscriptionAPI.getForTrip(tripId)
    // The participant of a servant trip is stored as the trip assignment.
    return rows.filter((row) => row.assignmentId != null)
  },
  summary: async (tripId) => {
    const rows = await ServantTripSubscriptionAPI.getForTrip(tripId)
    return rows
      .filter((row) => row.assignmentId != null)
      .map((row) => ({
        teacher_id: row.assignmentId,
        teacher_name: row.boyName || row.teacherName || '',
        total_paid: (row.totalPaid ?? 0) - (row.totalRecovered ?? 0),
        remaining: (row.tripCost ?? 0) - (row.totalPaid ?? 0),
        registered: Boolean(row.registered),
      }))
  },
  create: (body) =>
    SubscriptionAPI.create({
      assignmentId: body.teacher_id,
      teacherAssignmentId: body.teacher_id,
      tripId: body.trip_id,
      type: body.type,
      value: body.value,
      note: body.note,
      date: body.date,
    }),
  // Wrapped, not referenced: `SubscriptionAPI` is declared below this block,
  // so reading the function at module-evaluation time is a TDZ crash.
  update: (id, body) => SubscriptionAPI.update(id, body),
  remove: (id) => SubscriptionAPI.remove(id),
}

/* -------------------------------------------------------- subscriptions */
const subscriptionRow = (row) => ({
  ...row,
  assignmentId: row.boy_assignment_id ?? row.boy_id ?? null,
  teacherAssignmentId: row.teacher_assignment_id ?? null,
  boyName: row.boy_name ?? '',
  teacherName: row.teacher_name ?? '',
  tripName: row.trip_name ?? '',
  paymentType: row.payment_type ?? 'money',
})

export const SubscriptionAPI = {
  list: async () => ((await api.get('/subscriptions')) || []).map(subscriptionRow),
  getForTrip: async (tripId) =>
    ((await api.get(`/subscriptions/trip/${tripId}`)) || []).map(subscriptionRow),
  getBoys: async (tripId) =>
    ((await api.get(`/subscriptions/trip/${tripId}/boys`)) || []).map((row) => ({
      assignmentId: row.boy_id,
      fullName: row.boy_name,
      totalPaid: row.total_paid,
    })),
  getTripSummary: async (tripId) =>
    ((await api.get(`/subscriptions/trip/${tripId}/summary`)) || []).map((row) => ({
      assignmentId: row.boy_id,
      fullName: row.boy_name,
      tripId: row.trip_id,
      tripName: row.trip_name,
      tripCost: row.trip_cost,
      totalCharged: row.total_charged,
      totalRecovered: row.total_recovered,
      totalPaid: row.total_paid,
      remaining: row.remaining,
      registered: row.registered,
    })),
  getBoyTripSummary: async (tripId, assignmentId) => {
    const row = await api.get(`/subscriptions/trip/${tripId}/boy/${assignmentId}/summary`)
    return {
      ...row,
      assignmentId: row.boy_id,
      fullName: row.boy_name,
      tripId: row.trip_id,
      tripName: row.trip_name,
      tripCost: row.trip_cost,
      totalCharged: row.total_charged,
      totalRecovered: row.total_recovered,
      totalPaid: row.total_paid,
      remaining: row.remaining,
      registered: row.registered,
    }
  },
  create: (body) =>
    api.post('/subscriptions', {
      [WIRE.boyAssignmentNew]: body.assignmentId,
      [WIRE.teacherAssignmentNew]: body.teacherAssignmentId,
      trip_id: body.tripId,
      type: body.type,
      value: body.value,
      payment_type: body.paymentType ?? 'money',
      note: body.note,
      date: body.date,
    }),
  update: (id, body) => api.patch(`/subscriptions/${id}`, body),
  remove: (id) => api.del(`/subscriptions/${id}`),
}

/* ---------------------------------------------------------------- groups */
export const GroupAPI = {
  list: async (params = {}) => {
    const raw = await api.get('/groups', {
      class_id: params.classId ?? params.class_id,
      [WIRE.teacherAssignment]: params.teacherAssignmentId,
      team_id: params.teamId,
    })
    return toGroupBoard(raw)
  },
  assign: async (teacherAssignmentId, boyAssignmentIds) => {
    const result = await api.post('/groups/assign', {
      [WIRE.teacherAssignment]: teacherAssignmentId,
      boy_ids: boyAssignmentIds,
    })
    invalidateDirectory()
    return result
  },
  /** No `teacherAssignmentId` -> out of every group; with it -> that group only. */
  unassign: (boyAssignmentIds, teacherAssignmentId = null) =>
    api.post('/groups/unassign', {
      boy_ids: boyAssignmentIds,
      ...(teacherAssignmentId ? { [WIRE.teacherAssignment]: teacherAssignmentId } : {}),
    }),
  template: (classId) =>
    download('/groups/template', { class_id: classId }, 'follow-up-groups-template.xlsx'),
  import: (file) => api.upload('/groups/import', file),
  export: (classId) =>
    download('/groups/export', { class_id: classId }, 'follow-up-groups.xlsx'),
}

/* ------------------------------------------------------------------ teams */
const teamRow = (row) => ({
  teamId: row.id,
  churchId: row.church_id,
  classId: row.class_id,
  className: row.class_name ?? '',
  name: row.team_name,
  boysCount: row.member_count ?? 0,
  servantsCount: row.teacher_count ?? 0,
})

const teamMemberRow = (row) => ({
  id: row.id,
  teamId: row.team_id,
  assignmentId: row.assignment_id,
  personId: row.person_id,
  fullName: row.person_name,
  roleName: canonicalRoleName(row.role_name),
  memberType: row.member_type,
  classId: row.class_id,
})

export const TeamAPI = {
  list: async ({ classId } = {}) =>
    ((await api.get('/teams', { class_id: classId })) || []).map(teamRow),
  create: async ({ name, classId }) => teamRow(await api.post('/teams', { team_name: name, class_id: classId })),
  update: async (teamId, body) =>
    teamRow(
      await api.patch(`/teams/${teamId}`, {
        ...(body.name !== undefined ? { team_name: body.name } : {}),
        ...(body.classId !== undefined ? { class_id: body.classId } : {}),
      }),
    ),
  remove: (teamId) => api.del(`/teams/${teamId}`),
}

export const TeamMemberAPI = {
  list: async ({ teamId } = {}) =>
    ((await api.get('/team-members', { team_id: teamId }, { skipAssignment: true })) || []).map(teamMemberRow),
  add: async (teamId, assignmentId) =>
    teamMemberRow(await api.post('/team-members', { team_id: teamId, assignment_id: assignmentId })),
  addMany: (teamId, assignmentIds) =>
    api.post('/team-members/bulk', { team_id: teamId, assignment_ids: assignmentIds }),
  remove: (rowId) => api.del(`/team-members/${rowId}`),
  unassign: (teamId, assignmentIds) =>
    api.post('/team-members/unassign', { team_id: teamId, assignment_ids: assignmentIds }),
}

/* ------------------------------------------------------------- dashboard */
export const DashboardAPI = {
  summary: (params) => api.get('/dashboard/summary', params),
  /** "تفاصيل الخدام" as a plain .xlsx, in the order the screen shows it. */
  exportTeachers: (params) =>
    download('/dashboard/teachers/export', params, 'servants-details.xlsx'),
  boyProfile: async (assignmentId) => {
    // The dashboard still answers with legacy field names. Translate the only
    // two the screen reads so feature code stays canonical.
    const raw = await api.get(`/dashboard/boys/${assignmentId}`)
    return {
      ...raw,
      followups: (raw.followups || []).map((row) => ({
        ...row,
        teacherAssignmentId: row.teacher_assignment_id ?? row.teacher_id ?? null,
        teacherName: row.teacher_name ?? null,
      })),
    }
  },
  birthdays: (params) => api.get('/dashboard/birthdays', params),
  /** Create a competition from a dashboard list and register its boys. */
  createCompetition: (body) => api.post('/dashboard/competitions', body),
  followUpPerformance: (params) => api.get('/dashboard/follow-up', params),
  /** The home screen's own numbers: last week and the season, already scoped
   *  to the login (a servant gets his group, an amin his class). */
  myPerformance: () => api.get('/dashboard/my-performance'),
  todayCheckTasks: (params) => api.get('/dashboard/today-check/tasks', params),
  todayCheck: (params) => api.get('/dashboard/today-check', params),
  exportTodayCheck: (params) =>
    download('/dashboard/today-check/export', params, 'today-check.xlsx'),
}

/* ---------------------------------------------------------------- locations */
/**
 * Location tracking. The backend still exposes `/locations/boys/{id}` and
 * `/locations/teachers/{id}`; both path ids are assignment ids. There is no
 * unified person route yet (see MIGRATION_MAP questions).
 */
export const LocationAPI = {
  recordBoyLocation: (assignmentId, body) =>
    api.post(`/locations/boys/${assignmentId}`, body),
  recordTeacherLocation: (assignmentId, body) =>
    api.post(`/locations/teachers/${assignmentId}`, body),
  recordMyLocation: (body) => api.post('/locations/boys/me', body),
  getCurrentBoyLocation: (assignmentId) =>
    api.get(`/locations/boys/${assignmentId}/current`),
  /**
   * The home-visit map: every house in scope, the nearest-first route, its
   * legs and the drawable polyline.
   */
  route: (params) => api.get('/locations/map', params),
}

/* ---------------------------------------------------------------- churches */
export const ChurchAPI = {
  list: async () => asList(await api.get('/churches')),
  get: (id) => api.get(`/churches/${id}`),
  create: (body) => api.post('/churches', body),
  update: (id, body) => api.patch(`/churches/${id}`, body),
  remove: (id) => api.del(`/churches/${id}`),
}

export const SeedAPI = {
  demo: () => api.post('/seed'),
}

/* ------------------------------------------------------------------ SaaS */
/**
 * Packages + one church's subscription.
 *
 * The subscription payload carries the plan, the expiry, the persons usage
 * and the enabled feature keys, so the UI never guesses what a church bought.
 */
export const SaaPlanAPI = {
  list: async () => asList(await api.get('/saas/plans')),
  /** No login: the public pricing page reads this one. */
  publicList: async () => asList(await api.get('/saas/plans/public')),
  create: (body) => api.post('/saas/plans', body),
  update: (id, body) => api.patch(`/saas/plans/${id}`, body),
  remove: (id) => api.del(`/saas/plans/${id}`),
  features: async () => asList(await api.get('/saas/features')),
}

export const SaaSApi = {
  /** The caller's church subscription (owner: pass the church id). */
  subscription: (churchId) =>
    api.get('/saas/subscription', churchId ? { church_id: churchId } : undefined),
  activate: (churchId, body) => api.put(`/saas/churches/${churchId}/plan`, body),
  setExpiry: (churchId, expiryDate) =>
    api.put(
      `/saas/churches/${churchId}/expiry${expiryDate ? `?expiry_date=${expiryDate}` : ''}`,
      {},
    ),
}

/* ------------------------------------------------------- notifications */
/* ------------------------------------------------------------------ visits */
/** Confession appointment windows and requests for the churches' fathers. */
export const VisitFatherAPI = {
  list: async () => asList(await api.get('/visit-fathers')).map(toVisitFather),
}

export const VisitSlotAPI = {
  list: async ({ fatherId, dateFrom, dateTo } = {}) =>
    asList(
      await api.get('/visit-slots', {
        father_id: fatherId,
        date_from: dateFrom,
        date_to: dateTo,
      }),
    ).map(toVisitSlot),
  available: async ({ fatherId, date } = {}) =>
    asList(await api.get('/visit-slots/available', { father_id: fatherId, date })).map(
      (row) => ({ timeFrom: row.time_from, timeTo: row.time_to }),
    ),
  create: async ({ fatherAssignmentId, date, timeFrom, timeTo }) =>
    toVisitSlot(
      await api.post('/visit-slots', {
        father_id: fatherAssignmentId,
        date,
        time_from: timeFrom,
        time_to: timeTo,
      }),
    ),
  update: async (slotId, { date, timeFrom, timeTo }) =>
    toVisitSlot(
      await api.patch(`/visit-slots/${slotId}`, {
        date,
        time_from: timeFrom,
        time_to: timeTo,
      }),
    ),
  remove: (slotId) => api.del(`/visit-slots/${slotId}`),
}

/**
 * شخص مش مسجل: `persons` + تعيين «ولد» لو الفصل متاح.
 * مشترك بين حجز الميعاد وتسجيل الاعتراف.
 */
function newPersonPayload(person) {
  return {
    full_name: person.fullName,
    ...(person.gender ? { gender: person.gender } : {}),
    ...(person.birthDate ? { birth_date: person.birthDate } : {}),
    ...(person.phone ? { phone: person.phone } : {}),
    ...(person.phone2 ? { phone_2: person.phone2 } : {}),
    ...(person.zone ? { zone: person.zone } : {}),
    ...(person.address ? { address: person.address } : {}),
    ...(person.nationalId ? { national_id: person.nationalId } : {}),
    ...(person.note ? { note: person.note } : {}),
    ...(person.classId ? { class_id: Number(person.classId) } : {}),
  }
}

export const VisitReqAPI = {
  list: async ({ status, fatherId, personId, dateFrom, dateTo, mine } = {}) =>
    asList(
      await api.get('/visit-requests', {
        status,
        father_id: fatherId,
        person_id: personId,
        date_from: dateFrom,
        date_to: dateTo,
        mine,
      }),
    ).map(toVisitRequest),
  get: async (requestId) => toVisitRequest(await api.get(`/visit-requests/${requestId}`)),
  /**
   * حجز لشخص موجود (`personId`) أو لشخص جديد (`newPerson`).
   *
   * `newPerson.classId` اختياري: لو اتحدد بيتعين «ولد» في الفصل ده، ولو مش
   * متاح الشخص بيتحفظ في persons بس ويتعين بعدين من الشعب.
   */
  create: async ({
    fatherAssignmentId,
    personId,
    newPerson,
    visitDate,
    visitTime,
    minutes,
  }) =>
    toVisitRequest(
      await api.post('/visit-requests', {
        father_id: fatherAssignmentId,
        ...(personId ? { person_id: Number(personId) } : {}),
        ...(newPerson ? { new_person: newPersonPayload(newPerson) } : {}),
        visit_date: visitDate,
        visit_time: visitTime,
        minutes,
      }),
    ),
  approve: async (requestId, changes = {}) =>
    toVisitRequest(
      await api.post(`/visit-requests/${requestId}/approve`, {
        ...(changes.visitDate ? { visit_date: changes.visitDate } : {}),
        ...(changes.visitTime ? { visit_time: changes.visitTime } : {}),
        ...(changes.minutes ? { minutes: changes.minutes } : {}),
      }),
    ),
  reject: async (requestId, reason = '') =>
    toVisitRequest(
      await api.post(`/visit-requests/${requestId}/reject`, reason ? { reason } : {}),
    ),
  cancel: async (requestId) =>
    toVisitRequest(await api.post(`/visit-requests/${requestId}/cancel`)),
}

export const VisitAPI = {
  list: async ({ personId, fatherId, dateFrom, dateTo } = {}) =>
    asList(
      await api.get('/visits', {
        person_id: personId,
        father_id: fatherId,
        date_from: dateFrom,
        date_to: dateTo,
      }),
    ).map(toVisit),
  /** شخص موجود أو شخص جديد (`newPerson`) وقت تسجيل الاعتراف. */
  create: async ({
    personId,
    newPerson,
    visitDate,
    note,
    nextVisitDate,
    nextVisitTime,
    nextVisitMinutes,
    requestId,
  }) =>
    toVisit(
      await api.post('/visits', {
        ...(personId ? { person_id: Number(personId) } : {}),
        ...(newPerson ? { new_person: newPersonPayload(newPerson) } : {}),
        visit_date: visitDate,
        ...(note ? { note } : {}),
        ...(nextVisitDate ? { next_visit_date: nextVisitDate } : {}),
        ...(nextVisitDate && nextVisitTime ? { next_visit_time: nextVisitTime } : {}),
        ...(nextVisitDate && nextVisitMinutes
          ? { next_visit_minutes: Number(nextVisitMinutes) }
          : {}),
        ...(requestId ? { request_id: requestId } : {}),
      }),
    ),
  update: async (
    visitId,
    { visitDate, note, nextVisitDate, nextVisitTime, nextVisitMinutes },
  ) =>
    toVisit(
      await api.patch(`/visits/${visitId}`, {
        ...(visitDate ? { visit_date: visitDate } : {}),
        ...(note !== undefined ? { note } : {}),
        ...(nextVisitDate !== undefined ? { next_visit_date: nextVisitDate || null } : {}),
        ...(nextVisitDate && nextVisitTime ? { next_visit_time: nextVisitTime } : {}),
        ...(nextVisitDate && nextVisitMinutes
          ? { next_visit_minutes: Number(nextVisitMinutes) }
          : {}),
      }),
    ),
  remove: (visitId) => api.del(`/visits/${visitId}`),
  overview: async ({ status, classId, days = 60 } = {}) =>
    asList(await api.get('/visits/overview', { status, class_id: classId, days })).map(
      toVisitOverview,
    ),
}

/* --------------------------------------------------------------- inventory */
/** Teaching aids: categories, stock, requests, issues, returns, movements. */
export const InvCategoryAPI = {
  list: async () => asList(await api.get('/inventory/categories')).map(toInvCategory),
  create: async (name) => toInvCategory(await api.post('/inventory/categories', { name })),
  update: async (categoryId, name) =>
    toInvCategory(await api.patch(`/inventory/categories/${categoryId}`, { name })),
  remove: (categoryId) => api.del(`/inventory/categories/${categoryId}`),
}

/** أماكن التخزين: بنختار منها أثناء استلام بضاعة جديدة. */
export const InvLocationAPI = {
  list: async () =>
    asList(await api.get('/inventory/locations')).map(toInvLocation),
  create: async ({ name, note } = {}) =>
    toInvLocation(
      await api.post('/inventory/locations', {
        name,
        ...(note ? { note } : {}),
      }),
    ),
  update: async (locationId, body = {}) =>
    toInvLocation(
      await api.patch(`/inventory/locations/${locationId}`, {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.note !== undefined ? { note: body.note || null } : {}),
        ...(body.isActive !== undefined ? { is_active: body.isActive } : {}),
      }),
    ),
  remove: (locationId) => api.del(`/inventory/locations/${locationId}`),
}

export const InvItemAPI = {
  list: async ({ q, categoryId, returnable, lowStock, availableOnly } = {}) =>
    asList(
      await api.get('/inventory/items', {
        q,
        category_id: categoryId,
        returnable,
        low_stock: lowStock,
        available_only: availableOnly,
      }),
    ).map(toInvItem),
  get: async (itemId) => toInvItem(await api.get(`/inventory/items/${itemId}`)),
  // تاريخ الصنف كامل: الحركات والطلبات والتسليمات والاسترجاعات.
  history: async (itemId) => api.get(`/inventory/items/${itemId}/history`),
  create: async (body) =>
    toInvItem(
      await api.post('/inventory/items', {
        name: body.name,
        category_id: body.categoryId ?? null,
        unit: body.unit || 'قطعة',
        is_returnable: body.isReturnable !== false,
        low_stock_threshold: body.lowStockThreshold ?? null,
        location: body.location || null,
        location_id: body.locationId ? Number(body.locationId) : null,
        description: body.description || null,
        initial_qty: body.initialQty ?? 0,
      }),
    ),
  update: async (itemId, body) =>
    toInvItem(
      await api.patch(`/inventory/items/${itemId}`, {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.categoryId !== undefined ? { category_id: body.categoryId || null } : {}),
        ...(body.unit !== undefined ? { unit: body.unit } : {}),
        ...(body.isReturnable !== undefined ? { is_returnable: body.isReturnable } : {}),
        ...(body.lowStockThreshold !== undefined
          ? { low_stock_threshold: body.lowStockThreshold ?? null }
          : {}),
        ...(body.location !== undefined ? { location: body.location || null } : {}),
        ...(body.locationId !== undefined
          ? { location_id: body.locationId ? Number(body.locationId) : null }
          : {}),
        ...(body.description !== undefined
          ? { description: body.description || null }
          : {}),
      }),
    ),
  remove: (itemId) => api.del(`/inventory/items/${itemId}`),
  stockIn: async ({ note, locationId, lines }) =>
    asList(
      await api.post('/inventory/stock-in', {
        ...(note ? { note } : {}),
        ...(locationId ? { location_id: Number(locationId) } : {}),
        lines: lines.map((line) => ({ item_id: line.itemId, qty: line.qty })),
      }),
    ).map(toInvMovement),
  adjust: async (itemId, { newQty, reason }) =>
    toInvMovement(
      await api.post(`/inventory/items/${itemId}/adjust`, {
        new_qty: newQty,
        reason,
      }),
    ),
  writeOff: async (itemId, { qty, reason }) =>
    toInvMovement(
      await api.post(`/inventory/items/${itemId}/write-off`, { qty, reason }),
    ),
}

export const InvRequestAPI = {
  list: async ({ status, mine, dateFrom, dateTo } = {}) =>
    asList(
      await api.get('/inventory/requests', {
        status,
        mine,
        date_from: dateFrom,
        date_to: dateTo,
      }),
    ).map(toInvRequest),
  get: async (requestId) => toInvRequest(await api.get(`/inventory/requests/${requestId}`)),
  create: async ({ neededDate, classId, purpose, lines = [], customLines = [] }) =>
    toInvRequest(
      await api.post('/inventory/requests', {
        ...(neededDate ? { needed_date: neededDate } : {}),
        ...(classId ? { class_id: Number(classId) } : {}),
        ...(purpose ? { purpose } : {}),
        lines: lines.map((line) => ({ item_id: line.itemId, qty: line.qty })),
        ...(customLines.length
          ? {
              custom_lines: customLines.map((line) => ({
                name: line.name,
                unit: line.unit || 'قطعة',
                ...(line.categoryId ? { category_id: Number(line.categoryId) } : {}),
                qty: Number(line.qty),
                ...(line.note ? { note: line.note } : {}),
              })),
            }
          : {}),
      }),
    ),
  approve: async (requestId, lines) =>
    toInvRequest(
      await api.post(
        `/inventory/requests/${requestId}/approve`,
        lines ? { lines: lines.map((l) => ({ line_id: l.lineId, qty_approved: l.qtyApproved })) } : {},
      ),
    ),
  reject: async (requestId, reason = '') =>
    toInvRequest(
      await api.post(`/inventory/requests/${requestId}/reject`, reason ? { reason } : {}),
    ),
  cancel: async (requestId) =>
    toInvRequest(await api.post(`/inventory/requests/${requestId}/cancel`)),
  close: async (requestId) =>
    toInvRequest(await api.post(`/inventory/requests/${requestId}/close`)),
}

export const InvIssueAPI = {
  list: async ({ personId, requestId, dateFrom, dateTo } = {}) =>
    (
      await api.get('/inventory/issues', {
        person_id: personId,
        request_id: requestId,
        date_from: dateFrom,
        date_to: dateTo,
      })
    ).map(toInvIssue),
  get: async (issueId) => toInvIssue(await api.get(`/inventory/issues/${issueId}`)),
  create: async (body) =>
    toInvIssue(
      await api.post('/inventory/issues', {
        issued_to_person_id: Number(body.issuedToPersonId),
        ...(body.requestId ? { request_id: body.requestId } : {}),
        ...(body.expectedReturnDate ? { expected_return_date: body.expectedReturnDate } : {}),
        ...(body.note ? { note: body.note } : {}),
        lines: body.lines.map((line) => ({
          item_id: line.itemId,
          qty: line.qty,
          is_returnable: line.isReturnable !== false,
          ...(line.requestLineId ? { request_line_id: line.requestLineId } : {}),
        })),
      }),
    ),
  returnLines: async (issueId, { returnedByPersonId, lines }) =>
    toInvIssue(
      await api.post(`/inventory/issues/${issueId}/return`, {
        ...(returnedByPersonId
          ? { returned_by_person_id: Number(returnedByPersonId) }
          : {}),
        lines: lines.map((line) => ({
          issue_line_id: line.issueLineId,
          qty_returned: line.qtyReturned,
          qty_lost: line.qtyLost,
          ...(line.note ? { note: line.note } : {}),
        })),
      }),
    ),
  void: async (issueId, reason) =>
    toInvIssue(await api.post(`/inventory/issues/${issueId}/void`, { reason })),
}

export const InventoryAPI = {
  outstanding: async ({ personId, itemId, overdue, mine } = {}) =>
    (
      await api.get('/inventory/outstanding', {
        person_id: personId,
        item_id: itemId,
        overdue,
        mine,
      })
    ).map(toInvOutstanding),
  summary: async () => toInvSummary(await api.get('/inventory/summary')),
  movements: async ({ itemId, type, personId, dateFrom, dateTo } = {}) =>
    (
      await api.get('/inventory/movements', {
        item_id: itemId,
        type,
        person_id: personId,
        date_from: dateFrom,
        date_to: dateTo,
      })
    ).map(toInvMovement),
}

/* ---------------------------------------------------------------- lessons */
/**
 * The class-plan module. `teacher_id` on the wire is a servant *assignment* id
 * (the same convention as the rest of the app); this block is the only place
 * that knows it.
 */
export const LessonTypeAPI = {
  list: async () => toLessonTypes(await api.get('/lesson-types')),
}

export const LessonAPI = {
  list: async ({ kind, q, isActive, classId, dateFrom, dateTo } = {}) =>
    (
      await api.get('/lessons', {
        kind,
        q,
        is_active: isActive,
        class_id: classId,
        date_from: dateFrom,
        date_to: dateTo,
      })
    ).map(toLesson),
  get: async (lessonId) => toLesson(await api.get(`/lessons/${lessonId}`)),
  create: async (body) =>
    toLesson(
      await api.post('/lessons', {
        kind: body.kind,
        type: body.type,
        address: body.address,
        ...(body.description ? { description: body.description } : {}),
        ...(body.reference ? { reference: body.reference } : {}),
        ...(body.minutes !== undefined && body.minutes !== null && body.minutes !== ''
          ? { minutes: Number(body.minutes) }
          : {}),
        ...(body.sortOrder !== undefined && body.sortOrder !== null
          ? { sort_order: Number(body.sortOrder) }
          : {}),
        ...(body.weekday !== undefined && body.weekday !== null
          ? { weekday: Number(body.weekday) }
          : {}),
        ...(body.teacherIds?.length
          ? { teacher_ids: body.teacherIds.map(Number) }
          : {}),
        assignments: (body.assignments || []).map((item) => ({
          class_id: Number(item.classId),
          date: item.date,
          ...(item.minutes !== undefined && item.minutes !== null && item.minutes !== ''
            ? { minutes: Number(item.minutes) }
            : {}),
        })),
      }),
    ),
  update: async (lessonId, body) =>
    toLesson(
      await api.patch(`/lessons/${lessonId}`, {
        ...(body.type !== undefined ? { type: body.type } : {}),
        ...(body.address !== undefined ? { address: body.address } : {}),
        ...(body.description !== undefined
          ? { description: body.description || null }
          : {}),
        ...(body.reference !== undefined ? { reference: body.reference || null } : {}),
        ...(body.minutes !== undefined
          ? { minutes: body.minutes === '' || body.minutes === null ? null : Number(body.minutes) }
          : {}),
        ...(body.sortOrder !== undefined && body.sortOrder !== null
          ? { sort_order: Number(body.sortOrder) }
          : {}),
        ...(body.weekday !== undefined && body.weekday !== null
          ? { weekday: Number(body.weekday) }
          : {}),
        ...(body.isActive !== undefined ? { is_active: Boolean(body.isActive) } : {}),
      }),
    ),
  remove: (lessonId) => api.del(`/lessons/${lessonId}`),
}

export const LessonAssignAPI = {
  /** Attach an existing lesson to more classes/dates. */
  add: async (lessonId, items) =>
    toAssignmentsAdded(
      await api.post(`/lessons/${lessonId}/assignments`, {
        items: (items || []).map((item) => ({
          class_id: Number(item.classId),
          date: item.date,
          ...(item.minutes !== undefined && item.minutes !== null && item.minutes !== ''
            ? { minutes: Number(item.minutes) }
            : {}),
        })),
      }),
    ),
  update: async (assignId, body) =>
    toLessonAssign(
      await api.patch(`/lesson-assigns/${assignId}`, {
        ...(body.date !== undefined ? { date: body.date } : {}),
        ...(body.minutes !== undefined
          ? { minutes: body.minutes === '' || body.minutes === null ? null : Number(body.minutes) }
          : {}),
        ...(body.sortOrder !== undefined && body.sortOrder !== null
          ? { sort_order: Number(body.sortOrder) }
          : {}),
        ...(body.isSkipped !== undefined ? { is_skipped: Boolean(body.isSkipped) } : {}),
      }),
    ),
  remove: (assignId, force = false) =>
    api.del(`/lesson-assigns/${assignId}${force ? '?force=true' : ''}`),
  /** Replace the whole servant set of one assignment. */
  replaceMissions: async (assignId, teacherAssignmentIds) =>
    (
      await api.put(`/lesson-assigns/${assignId}/missions`, {
        teacher_ids: (teacherAssignmentIds || []).map(Number),
      })
    ).map(toMission),
}

export const PlanAPI = {
  list: async ({ classId, dateFrom, dateTo } = {}) =>
    (
      await api.get('/plan', {
        class_id: classId,
        date_from: dateFrom,
        date_to: dateTo,
      })
    ).map(toPlanItem),
  reorder: async ({ classId, date, orderedIds }) =>
    (
      await api.post('/plan/reorder', {
        class_id: Number(classId),
        date,
        ordered_ids: (orderedIds || []).map(Number),
      })
    ).map(toPlanItem),
  overview: async ({ dateFrom, dateTo } = {}) =>
    (
      await api.get('/plan/overview', {
        date_from: dateFrom,
        date_to: dateTo,
      })
    ).map(toPlanOverview),
}

/**
 * توزيعات الفقرات بالاكسيل: نزّل النموذج، املاه، ارفعه.
 * الرد: { summary, created, skipped, errors } — السطور الغلط بترجع بأرقامها.
 */
export const LessonExcelAPI = {
  template: () => download('/lessons/import/template', null, 'فقرات-التوزيعات.xlsx'),
  importFile: (file) => api.upload('/lessons/import', file),
}

export const MissionAPI = {
  mine: async ({ dateFrom, dateTo } = {}) =>
    (
      await api.get('/missions/mine', {
        date_from: dateFrom,
        date_to: dateTo,
      })
    ).map(toMyMission),
  list: async ({ assignId, teacherAssignmentId, classId, dateFrom, dateTo } = {}) =>
    (
      await api.get('/missions', {
        assign_id: assignId,
        teacher_id: teacherAssignmentId,
        class_id: classId,
        date_from: dateFrom,
        date_to: dateTo,
      })
    ).map(toMissionRow),
}

/* ------------------------------------------------ images & lesson files */
/**
 * Uploaded images / PDFs stored on Cloudflare R2. A person's photos live at
 * `/persons/{person_id}/images`; a lesson distribution's PDFs live at
 * `/lesson-assigns/{assign_id}/images`.
 */
export const ImageAPI = {
  forPerson: async (personId) =>
    (await api.get(`/persons/${personId}/images`)).map(toImage),
  uploadForPerson: async (personId, files, note = '') => {
    const rows = (await api.uploadFiles(`/persons/${personId}/images`, files, { note })).map(toImage)
    // The lists read the newest photo from the directory cache.
    invalidateDirectory()
    return rows
  },
  updateNote: async (imageId, note) =>
    toImage(await api.patch(`/images/${imageId}`, { note })),
  remove: (imageId) => api.del(`/images/${imageId}`),
  /** Download the stored object through the API (keeps the file name). */
  download: async (image) => {
    const res = await api.raw(`/images/${image.id}/download`)
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = image.fileName || 'file'
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1500)
  },
}

export const ReferenceAPI = {
  list: async () => asList(await api.get('/reference-folders')).map(toReferenceFolder),
  create: async (body) =>
    toReferenceFolder(
      await api.post('/reference-folders', {
        name: body.name,
        parent_id: body.parentId ?? null,
        class_ids: (body.classIds || []).map(Number),
      }),
    ),
  update: async (folderId, body) =>
    toReferenceFolder(
      await api.patch(`/reference-folders/${folderId}`, {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.classIds !== undefined
          ? { class_ids: (body.classIds || []).map(Number) }
          : {}),
      }),
    ),
  remove: (folderId) => api.del(`/reference-folders/${folderId}`),
  files: async (folderId) =>
    asList(await api.get(`/reference-folders/${folderId}/images`)).map(toImage),
  /** بحث بالاسم في الفولدرات والملفات (اسم الفولدر أو الملف أو العنوان). */
  search: async (query) => {
    const raw = await api.get('/reference-folders/search', { q: query })
    const data = raw && typeof raw === 'object' ? raw : {}
    return {
      folders: asList(data.folders).map(toReferenceFolder),
      files: asList(data.files).map((row) => ({
        ...toImage(row),
        folderId: row.folder_id ?? null,
        folderName: row.folder_name ?? '',
      })),
    }
  },
  upload: async (folderId, files, note = '') =>
    asList(
      await api.uploadFiles(`/reference-folders/${folderId}/images`, files, {
        note,
      }),
    ).map(toImage),
}

export const LessonFileAPI = {
  list: async (assignId) =>
    (await api.get(`/lesson-assigns/${assignId}/images`)).map(toImage),
  upload: async (assignId, files, note = '') =>
    (await api.uploadFiles(`/lesson-assigns/${assignId}/images`, files, { note })).map(toImage),
}

/* ------------------------------------------------------------ face id */
/**
 * بصمة الوجه: تسجيل وجه الـ person_id ثم مطابقته مع أولاد الفصل وقت الحضور.
 * الرفع multipart (حقل file) والمطابقة ترجع أفضل ولد + درجة التشابه.
 */
const faceStatusRow = (row = {}) => ({
  assignmentId: row.assignment_id,
  personId: row.person_id,
  fullName: row.full_name ?? '',
  hasFace: Boolean(row.has_face),
  updatedAt: row.updated_at ?? null,
})

export const FaceAPI = {
  status: async (classId) =>
    ((await api.get(`/face/class/${classId}`)) || []).map(faceStatusRow),
  register: async (personId, file) =>
    faceStatusRow(await api.upload(`/face/persons/${personId}`, file)),
  /** يسجل أو يحدّث بصمة الوجه من آخر صورة مرفوعة للشخص (يمسح القديمة ويضيف من الأول). */
  registerFromLatestPhoto: async (personId) =>
    faceStatusRow(await api.post(`/face/persons/${personId}/register-from-latest-photo`, {})),
  registerFromPhotos: async (classId) => {
    const data = await api.post(`/face/class/${classId}/register-from-photos`, {})
    return {
      total: data.total ?? 0,
      registered: data.registered ?? 0,
      noPhoto: data.no_photo ?? 0,
      failed: data.failed ?? 0,
      rows: (data.rows || []).map(faceStatusRow),
    }
  },
  remove: (personId) => api.del(`/face/persons/${personId}`),
  match: async (classId, file) => {
    const row = await api.upload(`/face/class/${classId}/match`, file)
    return {
      matched: Boolean(row.matched),
      assignmentId: row.assignment_id ?? null,
      personId: row.person_id ?? null,
      fullName: row.full_name ?? '',
      score: row.score ?? null,
      threshold: row.threshold ?? 0.5,
    }
  },
}

/* ----------------------------------------------------------------- wallet */
const walletTxRow = (row) => ({
  id: row.id,
  amount: row.amount,
  kind: row.kind,
  note: row.note ?? '',
  createdAt: row.created_at,
  createdByName: row.created_by_name ?? '',
})

const walletRow = (row) => ({
  personId: row.person_id,
  assignmentId: row.boy_assignment_id,
  fullName: row.boy_name ?? '',
  balance: row.balance ?? 0,
  transactions: (row.transactions || []).map(walletTxRow),
})

const budgetRow = (row) => ({
  id: row.id,
  classId: row.class_id,
  className: row.class_name ?? '',
  serviceYearName: row.service_year_name ?? '',
  limitAmount: row.limit_amount ?? 0,
  used: row.used ?? 0,
  remaining: row.remaining ?? 0,
})

const standingRow = (row) => ({
  teamId: row.team_id,
  teamName: row.team_name,
  classId: row.class_id,
  balance: row.balance ?? 0,
  totalReceived: row.total_received ?? 0,
  totalDeducted: row.total_deducted ?? 0,
})

export const WalletAPI = {
  budgets: async (classId) =>
    (await api.get('/wallet/budgets', classId ? { class_id: classId } : undefined)).map(budgetRow),
  setBudget: async ({ classId, limitAmount }) =>
    budgetRow(await api.put('/wallet/budgets', { class_id: classId, limit_amount: limitAmount })),
  boy: async (assignmentId) => walletRow(await api.get(`/wallet/boys/${assignmentId}`)),
  send: async ({ assignmentId, amount, note }) =>
    walletRow(
      await api.post('/wallet/send', {
        boy_assignment_id: assignmentId,
        amount,
        note: note || undefined,
      }),
    ),
  adjust: async ({ assignmentId, direction, amount, note }) =>
    walletRow(
      await api.post('/wallet/adjust', {
        boy_assignment_id: assignmentId,
        direction,
        amount,
        note: note || undefined,
      }),
    ),
  teamStandings: async (classId) =>
    (await api.get('/wallet/teams/standings', { class_id: classId })).map(standingRow),
  teamSend: async ({ teamId, amount, note }) =>
    (
      await api.post('/wallet/teams/send', {
        team_id: teamId,
        amount,
        note: note || undefined,
      })
    ).map(standingRow),
  teamAdjust: async ({ teamId, direction, amount, note }) =>
    (
      await api.post('/wallet/teams/adjust', {
        team_id: teamId,
        direction,
        amount,
        note: note || undefined,
      })
    ).map(standingRow),
  teamEntries: (teamId) => api.get(`/wallet/teams/${teamId}/entries`),
}

export const BoyMeAPI = {
  overview: () => api.get('/boy/me/overview'),
  payTrip: (tripId) => api.post(`/boy/me/trips/${tripId}/pay-tokens`),
  updateProfile: (body) => api.patch('/boy/me/profile', body),
}

export const NotificationAPI = {
  vapidKey: () => api.get('/notifications/vapid-key'),
  subscribe: (body) => api.put('/notifications/subscription', body),
  /** `class_id` narrows the counts to one audience; empty means every class. */
  status: (params) => api.get('/notifications/status', params),
  /** `teacher_assignment_ids` narrows the send to named servants. */
  send: (body) => api.post('/notifications/send', body),
  log: (params) => api.get('/notifications/log', params),
  /** The header bell — every message written for *this* login. */
  inbox: (params) => api.get('/notifications/inbox', params),
  unread: () => api.get('/notifications/inbox/unread'),
  markRead: (id) => api.patch(`/notifications/inbox/${id}/read`),
  markAllRead: () => api.patch('/notifications/inbox/read-all'),
}
