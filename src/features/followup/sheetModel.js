import { normalizeSearch } from '../../lib/search'

/** Which boys are on this sheet? (all, or one servant's group) */
export function rosterFor(boys, groups, teacherAssignmentId) {
  const all = boys || []
  if (!teacherAssignmentId) return all
  const group = (groups?.groups || []).find(
    (g) => String(g.teacherAssignmentId) === String(teacherAssignmentId),
  )
  if (!group) return all
  const ids = new Set(group.boys.map((b) => b.assignmentId))
  return all.filter((b) => ids.has(b.assignmentId))
}

/** boy assignment id -> the servant responsible for him (his group owner). */
export function groupOwnerMap(groups) {
  const map = new Map()
  for (const g of groups?.groups || []) {
    for (const b of g.boys) map.set(b.assignmentId, g.teacherAssignmentId)
  }
  return map
}

/** boy assignment id -> the follow-up logged for him on the sheet date (newest first). */
export function followedByBoyMap(rows) {
  const map = new Map()
  for (const row of rows || []) {
    if (!map.has(row.boyAssignmentId)) map.set(row.boyAssignmentId, row)
  }
  return map
}

/** boy assignment id -> how many follow-ups were logged for him on the sheet date. */
export function logCountByBoy(rows) {
  const map = new Map()
  for (const row of rows || [])
    map.set(row.boyAssignmentId, (map.get(row.boyAssignmentId) || 0) + 1)
  return map
}

/** Search + the done/todo filter over the serialized follow-ups. */
export function filterRoster(roster, query, status, followed) {
  const q = normalizeSearch(query)
  return (roster || []).filter((b) => {
    const logged = followed?.has(b.assignmentId)
    if (q && !normalizeSearch(b.fullName).includes(q) && !normalizeSearch(b.phone).includes(q))
      return false
    if (status === 'done' && !logged) return false
    if (status === 'todo' && logged) return false
    return true
  })
}
