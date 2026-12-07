/**
 * adapters.js — the only place that knows the new backend shape.
 *
 * The API speaks *persons* (`/persons`) and *assignments* (`/user-assignments`):
 * a person exists once, and every role he holds is an assignment row
 * (person + role + class). The screens still think in boys and servants, so
 * this module joins the two worlds and hands every screen one canonical row:
 *
 *   {
 *     assignmentId, personId, roleId, roleName, classId, className,
 *     churchId, isActive,
 *     fullName, gender, birthDate, phone, phone2, zone, address, lat, lng,
 *     fatherName, nationalId, skills, note, issueFlag, lastVisitDate,
 *     // group / attendance extras, when present
 *     teacherAssignmentId, teacherName, present, absent, percent, lastFollowup
 *   }
 *
 * **The ID rule:** a "boy" or "servant" shown by a screen is an assignment.
 * `assignmentId` is the id every URL, React key and request uses. `personId`
 * is only for the person endpoints (`/persons/{person_id}`).
 */

import { ROLE_NAMES } from './roles'

/** Role ids are seeded in this order; `/roles` is preferred when reachable. */
export const ROLE_IDS = {
  boy: 1,
  teacher: 2,
  admin: 3,
  general_admin: 4,
  abona: 5,
  super_admin: 6,
}

const lower = (value) => (value == null ? '' : String(value).toLowerCase())

/** A role list from `/roles`, as `{ [id]: 'boy' }`. Falls back to the seed order. */
export function roleNamesFrom(roles = []) {
  const map = { ...ROLE_NAMES }
  for (const role of roles) {
    if (role?.id != null && role?.name) map[role.id] = lower(role.name)
  }
  return map
}

/** One `/persons` row -> canonical person fields (no ids renamed away). */
export function toPerson(raw) {
  if (!raw) return null
  return {
    personId: raw.id,
    churchId: raw.church_id,
    fullName: raw.full_name ?? '',
    gender: raw.gender ?? '',
    birthDate: raw.birth_date ?? '',
    phone: raw.phone ?? '',
    phone2: raw.phone_2 ?? '',
    zone: raw.zone ?? '',
    address: raw.address ?? '',
    lat: raw.latitude ?? null,
    lng: raw.longitude ?? null,
    fatherName: raw.father_name ?? '',
    nationalId: raw.national_id ?? '',
    skills: Array.isArray(raw.skills) ? raw.skills : [],
    note: raw.note ?? '',
    issueFlag: Boolean(raw.issue_flag),
    lastVisitDate: raw.last_visit_date ?? '',
    createdAt: raw.created_at ?? null,
    updatedAt: raw.updated_at ?? null,
  }
}

/** One `/user-assignments` row -> canonical assignment. */
export function toAssignment(raw, roleNames = ROLE_NAMES) {
  if (!raw) return null
  return {
    assignmentId: raw.id,
    personId: raw.person_id,
    roleId: raw.role_id,
    roleName: roleNames[raw.role_id] || '',
    classId: raw.class_id ?? null,
    churchId: raw.church_id ?? null,
    isActive: raw.is_active !== false,
    createdAt: raw.created_at ?? null,
  }
}

/** The inverse: canonical person fields -> `/persons` body. */
export function toPersonBody(row = {}) {
  return {
    full_name: String(row.fullName ?? row.full_name ?? '').trim(),
    gender: row.gender || null,
    birth_date: row.birthDate || row.birth_date || null,
    phone: row.phone?.trim() || null,
    phone_2: row.phone2?.trim() || row.phone_2 || null,
    zone: row.zone?.trim() || null,
    address: row.address?.trim() || null,
    latitude: row.lat ?? row.latitude ?? null,
    longitude: row.lng ?? row.longitude ?? null,
    father_name: row.fatherName || row.father_name || null,
    national_id: row.nationalId?.trim() || row.national_id || null,
    skills: Array.isArray(row.skills) ? row.skills : [],
    note: row.note?.trim() || null,
    issue_flag: Boolean(row.issueFlag ?? row.issue_flag),
  }
}

/**
 * PATCH body: only the fields the caller actually set. A missing key means
 * "leave it alone"; an explicit null means "clear it" (the backend accepts
 * both and only obeys what it receives).
 */
export function toPersonPatch(row = {}) {
  const out = {}
  const put = (wire, value) => {
    if (value !== undefined) out[wire] = value
  }
  if (row.fullName !== undefined) put('full_name', String(row.fullName ?? '').trim())
  if (row.gender !== undefined) put('gender', row.gender || null)
  if (row.birthDate !== undefined) put('birth_date', row.birthDate || null)
  if (row.phone !== undefined) put('phone', row.phone?.trim() || null)
  if (row.phone2 !== undefined) put('phone_2', row.phone2?.trim() || null)
  if (row.zone !== undefined) put('zone', row.zone?.trim() || null)
  if (row.address !== undefined) put('address', row.address?.trim() || null)
  if (row.lat !== undefined) put('latitude', row.lat)
  if (row.lng !== undefined) put('longitude', row.lng)
  if (row.fatherName !== undefined) put('father_name', row.fatherName || null)
  if (row.nationalId !== undefined) put('national_id', row.nationalId?.trim() || null)
  if (row.skills !== undefined) put('skills', Array.isArray(row.skills) ? row.skills : [])
  if (row.note !== undefined) put('note', row.note?.trim() || null)
  if (row.issueFlag !== undefined) put('issue_flag', Boolean(row.issueFlag))
  return out
}

/**
 * Join a person, an assignment, a class and the group roster into the single
 * row the screens consume. `extra` carries attendance / group columns.
 */
export function toDirectoryRow(person, assignment, { className = '', extra = {} } = {}) {
  return {
    // identity (assignment first — it is the id screens use)
    assignmentId: assignment.assignmentId,
    personId: person.personId,
    roleId: assignment.roleId,
    roleName: assignment.roleName,
    classId: assignment.classId,
    className,
    churchId: assignment.churchId,
    isActive: assignment.isActive,
    // person
    fullName: person.fullName,
    gender: person.gender,
    birthDate: person.birthDate,
    phone: person.phone,
    phone2: person.phone2,
    zone: person.zone,
    address: person.address,
    lat: person.lat,
    lng: person.lng,
    fatherName: person.fatherName,
    nationalId: person.nationalId,
    skills: person.skills,
    note: person.note,
    issueFlag: person.issueFlag,
    lastVisitDate: person.lastVisitDate,
    createdAt: person.createdAt,
    updatedAt: person.updatedAt,
    // group / stats
    teacherAssignmentId: null,
    teacherName: '',
    present: null,
    absent: null,
    percent: null,
    lastFollowup: null,
    ...extra,
  }
}

/**
 * Build the whole directory from the four reads. `groups` is the `/groups`
 * payload ({ groups, unassigned }) or null when the login may not read it.
 */
export function buildDirectory({ persons = [], assignments = [], classes = [], roles = [], groups = null }) {
  const roleNames = roleNamesFrom(roles)
  const classById = new Map(classes.map((c) => [c.id, c]))
  const personById = new Map()
  for (const raw of persons) {
    const person = toPerson(raw)
    if (person) personById.set(person.personId, person)
  }

  // boy assignment id -> { teacherAssignmentId, teacherName, stats }
  const groupByBoy = new Map()
  const teacherByAssignment = new Map()
  if (groups) {
    for (const group of groups.groups || []) {
      teacherByAssignment.set(group.teacher_id, {
        teacherAssignmentId: group.teacher_id,
        teacherName: group.teacher_name || '',
        classId: group.class_id ?? null,
      })
      for (const boy of group.boys || []) {
        groupByBoy.set(boy.boy_id, {
          teacherAssignmentId: group.teacher_id,
          teacherName: group.teacher_name || '',
          present: boy.present ?? null,
          absent: boy.absent ?? null,
          percent: boy.percent ?? null,
          lastFollowup: boy.last_followup ?? null,
        })
      }
    }
    for (const boy of groups.unassigned || []) {
      if (!groupByBoy.has(boy.boy_id)) {
        groupByBoy.set(boy.boy_id, {
          teacherAssignmentId: null,
          teacherName: '',
          present: boy.present ?? null,
          absent: boy.absent ?? null,
          percent: boy.percent ?? null,
          lastFollowup: boy.last_followup ?? null,
        })
      }
    }
  }

  const rows = []
  for (const raw of assignments) {
    const assignment = toAssignment(raw, roleNames)
    if (!assignment) continue
    const person = personById.get(assignment.personId)
    if (!person) continue
    const className = classById.get(assignment.classId)?.name || ''
    const extra = groupByBoy.get(assignment.assignmentId) || {}
    rows.push(toDirectoryRow(person, assignment, { className, extra }))
  }

  const byAssignment = new Map(rows.map((row) => [row.assignmentId, row]))
  const byPerson = new Map()
  for (const row of rows) {
    const list = byPerson.get(row.personId) || []
    list.push(row)
    byPerson.set(row.personId, list)
  }

  return {
    rows,
    roleNames,
    personById,
    classById,
    byAssignment,
    byPerson,
    teacherByAssignment,
    groupByBoy,
  }
}

/** One raw group roster boy -> canonical roster row. */
export function toGroupBoy(raw = {}) {
  return {
    assignmentId: raw.boy_id ?? raw.assignmentId ?? raw.boy_assignment_id ?? null,
    fullName: raw.boy_name ?? raw.fullName ?? '',
    phone: raw.phone ?? '',
    issueFlag: Boolean(raw.issue_flag ?? raw.issueFlag),
    note: raw.note ?? '',
    present: raw.present ?? null,
    absent: raw.absent ?? null,
    percent: raw.percent ?? null,
    lastFollowup: raw.last_followup ?? raw.lastFollowup ?? null,
  }
}

/** One raw `/groups` group -> canonical group. */
export function toGroup(raw = {}) {
  const boys = (raw.boys || []).map(toGroupBoy)
  return {
    teacherAssignmentId: raw.teacher_id ?? raw.teacherAssignmentId ?? null,
    teacherName: raw.teacher_name ?? raw.teacherName ?? '',
    phone: raw.phone ?? '',
    classId: raw.class_id ?? raw.classId ?? null,
    note: raw.note ?? '',
    boysCount: raw.boys_count ?? raw.boysCount ?? boys.length,
    boys,
  }
}

/** The whole `/groups` payload -> canonical. */
export function toGroupBoard(raw) {
  if (!raw) return { groups: [], unassigned: [], unassignedCount: 0 }
  return {
    groups: (raw.groups || []).map(toGroup),
    unassigned: (raw.unassigned || []).map(toGroupBoy),
    unassignedCount: raw.unassigned_count ?? (raw.unassigned || []).length,
  }
}

/** The person fields a boy / servant row exposes (for search-before-create). */
export const personKeyOf = (row) =>
  String(row?.fullName ?? '').trim().replace(/\s+/g, ' ').toLowerCase()

/** Normalise a phone for equality checks (mirrors the backend). */
export const phoneKeyOf = (value) =>
  String(value ?? '')
    .trim()
    .replace(/[\s\-()]/g, '')
    .replace(/^\+20/, '0')
    .replace(/^0020/, '0')
