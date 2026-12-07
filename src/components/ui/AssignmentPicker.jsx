import { Select } from './Field'
import { useAuth } from '../../context/AuthContext'
import { ROLE_LABELS } from '../../lib/roles'

/**
 * AssignmentPicker — lets a user who holds several assignments switch the one
 * he is acting as. Each assignment is a (role + class + church) tuple.
 *
 * Placed in the topbar so it is reachable from every screen. When only one
 * assignment exists it renders nothing (no choice to make).
 */
export function AssignmentPicker() {
  const { assignments, activeAssignment, setActiveAssignment } = useAuth()

  if (!assignments || assignments.length <= 1) return null

  const labelFor = (a) => {
    const roleLabel = ROLE_LABELS[a.role?.name] || a.role?.name || 'دور'
    const className = a.class_id ? `— فصل ${a.class_id}` : ''
    const churchName = a.church_id ? `— كنيسة ${a.church_id}` : ''
    return `${roleLabel} ${className} ${churchName}`.trim()
  }

  return (
    <Select
      value={activeAssignment?.id ?? ''}
      onChange={(e) => setActiveAssignment(e.target.value)}
      className="select--plain"
      aria-label="اختيار المهمة النشطة"
      searchable
      searchPlaceholder="ابحث بمهمة..."
    >
      {assignments.map((a) => (
        <option key={a.id} value={a.id}>
          {labelFor(a)}
        </option>
      ))}
    </Select>
  )
}