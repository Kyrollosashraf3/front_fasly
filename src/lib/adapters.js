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

import { canonicalRoleName, ROLE_NAMES } from './roles'

/** Role ids are seeded in this order; `/roles` is preferred when reachable. */
export const ROLE_IDS = {
  user: 1,
  boy: 1,
  teacher: 2,
  admin: 3,
  general_admin: 4,
  abona: 5,
  super_admin: 6,
  assistant: 7,
  inventory_assistant: 8,
}


/** A role list from `/roles`, as `{ [id]: 'boy' }`. Falls back to the seed order. */
export function roleNamesFrom(roles = []) {
  const map = { ...ROLE_NAMES }
  for (const role of roles) {
    if (role?.id != null && role?.name) map[role.id] = canonicalRoleName(role.name)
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
    latestImageId: raw.latest_image_id ?? null,
    latestImageUrl: raw.latest_image_url ?? '',
    latestImageNote: raw.latest_image_note ?? '',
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
    serviceYearId: raw.service_year_id ?? null,
    endedAt: raw.ended_at ?? null,
    endReason: raw.end_reason ?? null,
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
    latestImageId: person.latestImageId ?? null,
    latestImageUrl: person.latestImageUrl ?? '',
    latestImageNote: person.latestImageNote ?? '',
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

/* ---------------------------------------------------------------- visits */
/** `/visit-fathers` row -> the father card/option the screen uses. */
export function toVisitFather(raw) {
  if (!raw) return null
  return {
    fatherAssignmentId: raw.father_id,
    fatherName: raw.father_name ?? '',
  }
}

/** Appointment window -> canonical slot row. */
export function toVisitSlot(raw = {}) {
  return {
    id: raw.id,
    fatherAssignmentId: raw.father_id,
    fatherName: raw.father_name ?? '',
    date: raw.date,
    timeFrom: raw.time_from,
    timeTo: raw.time_to,
  }
}

export function toVisitRequest(raw = {}) {
  return {
    id: raw.id,
    fatherAssignmentId: raw.father_id,
    fatherName: raw.father_name ?? '',
    personId: raw.person_id,
    personName: raw.person_name ?? '',
    personPhone: raw.person_phone ?? '',
    personPhone2: raw.person_phone_2 ?? '',
    requestedBy: raw.requested_by,
    requestedByName: raw.requested_by_name ?? '',
    visitDate: raw.visit_date,
    visitTime: raw.visit_time,
    minutes: raw.minutes ?? 20,
    status: raw.status,
    origVisitDate: raw.orig_visit_date ?? null,
    origVisitTime: raw.orig_visit_time ?? null,
    rejectReason: raw.reject_reason ?? '',
    requestedAt: raw.requested_at,
    respondedAt: raw.responded_at ?? null,
    respondedByName: raw.responded_by_name ?? '',
  }
}

/**
 * A confession record. `note` is a privacy field: it only exists when the
 * backend chose to send it, so a missing key stays `undefined` (never "").
 */
export function toVisit(raw = {}) {
  const row = {
    id: raw.id,
    fatherAssignmentId: raw.father_id,
    fatherName: raw.father_name ?? '',
    personId: raw.person_id,
    personName: raw.person_name ?? '',
    visitDate: raw.visit_date,
    nextVisitDate: raw.next_visit_date ?? null,
    requestId: raw.request_id ?? null,
  }
  if (Object.prototype.hasOwnProperty.call(raw, 'note')) row.note = raw.note ?? ''
  return row
}

export function toVisitOverview(raw = {}) {
  return {
    personId: raw.person_id,
    name: raw.name ?? '',
    classId: raw.class_id ?? null,
    lastVisitDate: raw.last_visit_date ?? null,
    lastFatherName: raw.last_father_name ?? '',
    nextVisitDate: raw.next_visit_date ?? null,
    daysSinceLast: raw.days_since_last ?? null,
    status: raw.status,
    hasUpcomingRequest: Boolean(raw.has_upcoming_request),
  }
}

/* ------------------------------------------------------------- inventory */
export function toInvCategory(raw = {}) {
  return { id: raw.id, name: raw.name ?? '' }
}

/** A storage place inside the store (ref / cupboard / sub-store). */
export function toInvLocation(raw = {}) {
  return {
    id: raw.id,
    name: raw.name ?? '',
    note: raw.note ?? '',
    isActive: raw.is_active !== false,
    itemsCount: raw.items_count ?? 0,
  }
}

export function toInvItem(raw = {}) {
  return {
    id: raw.id,
    name: raw.name ?? '',
    categoryId: raw.category_id ?? null,
    categoryName: raw.category_name ?? '',
    unit: raw.unit ?? '',
    isReturnable: Boolean(raw.is_returnable),
    lowStockThreshold: raw.low_stock_threshold ?? null,
    location: raw.location ?? '',
    locationId: raw.location_id ?? null,
    locationName: raw.location_name ?? raw.location ?? '',
    description: raw.description ?? '',
    qtyOnHand: raw.qty_on_hand ?? 0,
    reserved: raw.reserved ?? 0,
    available: raw.available ?? 0,
    isLow: Boolean(raw.is_low),
    isActive: raw.is_active !== false,
  }
}

export function toInvMovement(raw = {}) {
  return {
    id: raw.id,
    itemId: raw.item_id,
    itemName: raw.item_name ?? '',
    type: raw.type,
    qty: raw.qty ?? 0,
    personName: raw.person_name ?? '',
    locationId: raw.location_id ?? null,
    locationName: raw.location_name ?? '',
    note: raw.note ?? '',
    createdByName: raw.created_by_name ?? '',
    createdAt: raw.created_at,
    issueId: raw.issue_id ?? null,
  }
}

/** A request line — the wire id is `id`, the screen calls it lineId. */
export function toInvRequestLine(raw = {}) {
  return {
    lineId: raw.id,
    itemId: raw.item_id,
    itemName: raw.item_name ?? '',
    unit: raw.unit ?? '',
    qtyRequested: raw.qty_requested ?? 0,
    qtyApproved: raw.qty_approved ?? null,
    qtyIssued: raw.qty_issued ?? 0,
    note: raw.note ?? '',
    // صنف مش موجود في المخزن وقت الطلب — بيتضاف للأصناف لما الطلب يتقبل.
    isNewItem: Boolean(raw.is_new_item),
    requestedCategoryId: raw.requested_category_id ?? null,
    requestedCategoryName: raw.requested_category_name ?? '',
  }
}

export function toInvRequest(raw = {}) {
  return {
    id: raw.id,
    requestedBy: raw.requested_by,
    requestedByName: raw.requested_by_name ?? '',
    classId: raw.class_id ?? null,
    className: raw.class_name ?? '',
    neededDate: raw.needed_date ?? null,
    purpose: raw.purpose ?? '',
    status: raw.status,
    rejectReason: raw.reject_reason ?? '',
    requestedAt: raw.requested_at,
    decidedAt: raw.decided_at ?? null,
    decidedByName: raw.decided_by_name ?? '',
    lines: (raw.lines || []).map(toInvRequestLine),
  }
}

export function toInvIssueLine(raw = {}) {
  return {
    lineId: raw.id,
    itemId: raw.item_id,
    itemName: raw.item_name ?? '',
    unit: raw.unit ?? '',
    qty: raw.qty ?? 0,
    isReturnable: Boolean(raw.is_returnable),
    qtyReturned: raw.qty_returned ?? 0,
    qtyLost: raw.qty_lost ?? 0,
    remaining: raw.remaining ?? 0,
  }
}

export function toInvIssue(raw = {}) {
  return {
    id: raw.id,
    issuedToPersonId: raw.issued_to_person_id,
    personName: raw.person_name ?? '',
    issuedByName: raw.issued_by_name ?? '',
    issuedAt: raw.issued_at,
    requestId: raw.request_id ?? null,
    expectedReturnDate: raw.expected_return_date ?? null,
    note: raw.note ?? '',
    voidedAt: raw.voided_at ?? null,
    voidedByName: raw.voided_by_name ?? '',
    voidReason: raw.void_reason ?? '',
    lines: (raw.lines || []).map(toInvIssueLine),
  }
}

export function toInvOutstanding(raw = {}) {
  return {
    issueId: raw.issue_id,
    issuedAt: raw.issued_at,
    personId: raw.person_id,
    personName: raw.person_name ?? '',
    itemId: raw.item_id,
    itemName: raw.item_name ?? '',
    unit: raw.unit ?? '',
    qty: raw.qty ?? 0,
    qtyReturned: raw.qty_returned ?? 0,
    qtyLost: raw.qty_lost ?? 0,
    remaining: raw.remaining ?? 0,
    expectedReturnDate: raw.expected_return_date ?? null,
    isOverdue: Boolean(raw.is_overdue),
    daysOut: raw.days_out ?? 0,
  }
}

export function toInvSummary(raw = {}) {
  return {
    itemsCount: raw.items_count ?? 0,
    lowStockCount: raw.low_stock_count ?? 0,
    pendingRequests: raw.pending_requests ?? 0,
    approvedWaitingIssue: raw.approved_waiting_issue ?? 0,
    outstandingLines: raw.outstanding_lines ?? 0,
    overdueLines: raw.overdue_lines ?? 0,
  }
}

/* --------------------------------------------------------------- lessons */
/** `/lesson-types` -> picker lists (defaults + everything already used). */
export function toLessonTypes(raw = {}) {
  return {
    defaults: raw.defaults || [],
    used: raw.used || [],
  }
}

/** One «مراجع» folder row from `/reference-folders`. */
export function toReferenceFolder(raw = {}) {
  return {
    id: raw.id,
    churchId: raw.church_id ?? null,
    parentId: raw.parent_id ?? null,
    name: raw.name ?? '',
    classIds: raw.class_ids || [],
    classNames: raw.class_names || [],
    effectiveClassIds: raw.effective_class_ids || [],
    effectiveClassNames: raw.effective_class_names || [],
    fileCount: raw.file_count ?? 0,
    createdBy: raw.created_by ?? null,
    createdByName: raw.created_by_name ?? '',
    createdAt: raw.created_at ?? null,
    updatedAt: raw.updated_at ?? null,
  }
}

/** One uploaded image / PDF from `/images` or `/persons|lesson-assigns/{id}/images`. */
export function toImage(raw = {}) {
  const contentType = raw.content_type ?? ''
  return {
    id: raw.id,
    personId: raw.person_id ?? null,
    assignId: raw.lesson_assign_id ?? null,
    uploaderId: raw.user_id ?? null,
    uploaderName: raw.uploader_name ?? '',
    note: raw.note ?? '',
    fileName: raw.file_name ?? '',
    contentType,
    fileSize: raw.file_size ?? 0,
    storageKey: raw.storage_key ?? '',
    url: raw.image_url ?? '',
    createdAt: raw.created_at ?? null,
    isImage: contentType.startsWith('image/'),
  }
}

/** One distribution of a lesson in a class/day. */
export function toLessonAssign(raw = {}) {
  return {
    id: raw.id,
    classId: raw.class_id ?? null,
    className: raw.class_name ?? '',
    date: raw.date,
    minutes: raw.minutes ?? null,
    sortOrder: raw.sort_order ?? 0,
    isSkipped: Boolean(raw.is_skipped),
  }
}

/** A lesson row from the library, with its assignments. */
export function toLesson(raw = {}) {
  return {
    id: raw.id,
    churchId: raw.church_id ?? null,
    kind: raw.kind,
    type: raw.type ?? '',
    address: raw.address ?? '',
    description: raw.description ?? '',
    reference: raw.reference ?? '',
    minutes: raw.minutes ?? null,
    sortOrder: raw.sort_order ?? 0,
    weekday: raw.weekday ?? null,
    isActive: raw.is_active !== false,
    createdBy: raw.created_by ?? null,
    createdByName: raw.created_by_name ?? '',
    createdAt: raw.created_at ?? null,
    updatedAt: raw.updated_at ?? null,
    assignments: (raw.assignments || []).map(toLessonAssign),
  }
}

/** A servant responsible for one assignment (`teacher_id` is an assignment id). */
export function toMission(raw = {}) {
  return {
    id: raw.id,
    teacherAssignmentId: raw.teacher_id ?? null,
    teacherName: raw.teacher_name ?? '',
  }
}

/** One row of the class plan. */
export function toPlanItem(raw = {}) {
  return {
    assignId: raw.assign_id,
    lessonId: raw.lesson_id,
    kind: raw.kind,
    type: raw.type ?? '',
    address: raw.address ?? '',
    description: raw.description ?? '',
    reference: raw.reference ?? '',
    date: raw.date,
    minutes: raw.minutes ?? null,
    sortOrder: raw.sort_order ?? 0,
    isSkipped: Boolean(raw.is_skipped),
    isActive: raw.is_active !== false,
    missions: (raw.missions || []).map(toMission),
    needsServants: Boolean(raw.needs_servants),
    createdByName: raw.created_by_name ?? '',
    files: (raw.files || []).map(toImage),
  }
}

/** `GET /plan/overview` row. */
export function toPlanOverview(raw = {}) {
  return {
    classId: raw.class_id,
    className: raw.class_name ?? '',
    segments: raw.segments ?? 0,
    withoutServants: raw.without_servants ?? 0,
  }
}

/** `GET /missions/mine` row — one servant's own task. */
export function toMyMission(raw = {}) {
  return {
    missionId: raw.mission_id,
    assignId: raw.assign_id,
    date: raw.date,
    classId: raw.class_id,
    className: raw.class_name ?? '',
    kind: raw.kind,
    type: raw.type ?? '',
    address: raw.address ?? '',
    minutes: raw.minutes ?? null,
    coServants: raw.co_servants || [],
    files: (raw.files || []).map(toImage),
  }
}

/** `GET /missions` row (the amins' list). */
export function toMissionRow(raw = {}) {
  return {
    id: raw.id,
    assignId: raw.assign_id,
    teacherAssignmentId: raw.teacher_id ?? null,
    teacherName: raw.teacher_name ?? '',
    classId: raw.class_id,
    className: raw.class_name ?? '',
    date: raw.date,
    kind: raw.kind,
    type: raw.type ?? '',
    address: raw.address ?? '',
  }
}

/** `POST /lessons/{id}/assignments` -> { created, skipped }. */
export function toAssignmentsAdded(raw = {}) {
  return {
    created: (raw.created || []).map(toLessonAssign),
    skipped: (raw.skipped || []).map((row) => ({
      classId: row.class_id ?? null,
      date: row.date,
    })),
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
