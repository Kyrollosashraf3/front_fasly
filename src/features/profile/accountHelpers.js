export const OWNER_ROLES = ['teacher', 'admin']

export const EMPTY_USER = {
  phone: '',
  password: '',
  role: 'user',
  teacherAssignmentId: '',
  boyAssignmentId: '',
  class_ids: [],
}

/** How a login is addressed: the phone he signs in with. */
export const handleOf = (u) => u?.phone || '—'

const assignmentOf = (rows, u, roles) => {
  const list = rows || []
  // The wire still names the link `teacher_id` / `boy_id`; its value is an
  // assignment id, which is exactly what a canonical row carries.
  const linkedId = u?.teacher_id ?? u?.boy_id
  if (linkedId != null) {
    const hit = list.find((row) => String(row.assignmentId) === String(linkedId))
    if (hit) return hit
  }
  if (u?.person_id != null) {
    const hit = list.find(
      (row) =>
        String(row.personId) === String(u.person_id) && roles.includes(row.roleName),
    )
    if (hit) return hit
  }
  return null
}

/** The servant assignment a login is attached to. */
export const attachedTeacher = (teachers, u) => assignmentOf(teachers, u, ['teacher', 'admin'])

/** The boy assignment a login is attached to. */
export const attachedBoy = (boys, u) => assignmentOf(boys, u, ['user'])

/**
 * The name of an account, resolved from the loaded assignment rows or from the
 * person the login is linked to. Kept at module scope so the search/sort memo
 * can lean on it without re-creating it.
 */
export const accountName = (teachers, boys, u) => {
  const t = attachedTeacher(teachers, u)
  const b = attachedBoy(boys, u)
  return u?.display_name || t?.fullName || b?.fullName || ''
}

/** The classes a stage amin answers for, as a readable line. */
export const managedLabel = (u, classLabel) => {
  const ids = u?.managed_class_ids || []
  return ids.length ? ids.map(classLabel).join('، ') : 'بدون فصول'
}

/** What an account is attached to, as a readable line. */
export const linkedLabel = (teachers, boys, u, classLabel) => {
  if (!u) return '—'
  if (u.role === 'super_admin') return 'كل الفصول'
  if (u.role === 'general_admin') return managedLabel(u, classLabel)
  const t = attachedTeacher(teachers, u)
  if (t) return `${t.fullName} — ${classLabel(t.classId)}`
  const b = attachedBoy(boys, u)
  if (b) return `${b.fullName} — ${classLabel(b.classId)}`
  return u.person_id != null ? `شخص #${u.person_id}` : '—'
}

/** The class an account belongs to, from its linked assignment. */
export const classOfAccount = (teachers, boys, u, classLabel) => {
  if (u?.role === 'super_admin') return 'كل الفصول'
  if (u?.role === 'general_admin') return managedLabel(u, classLabel)
  const row = attachedTeacher(teachers, u) || attachedBoy(boys, u)
  return row?.classId != null ? classLabel(row.classId) : '—'
}
