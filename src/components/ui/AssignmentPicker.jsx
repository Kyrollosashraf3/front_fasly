import { Select } from './Field'
import { useAuth } from '../../context/AuthContext'
import { ROLE_LABELS } from '../../lib/roles'

/**
 * AssignmentPicker — lets a user who holds several assignments switch the one
 * he is acting as. Each assignment is a (role + class + church) tuple.
 *
 * Hidden when there is nothing meaningful to switch:
 * - only one assignment, or
 * - every assignment is the same role (e.g. a servant in one class, or a stage
 *   amin across several classes) — class scope is handled elsewhere.
 */
export function AssignmentPicker() {
  const { assignments, activeAssignment, setActiveAssignment } = useAuth()

  const active = (assignments || []).filter((a) => a?.isActive !== false)
  const distinctRoles = new Set(active.map((a) => a.roleName).filter(Boolean))
  if (active.length <= 1 || distinctRoles.size <= 1) return null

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
      {active.map((a) => (
        <option key={a.id} value={a.id}>
          {labelFor(a)}
        </option>
      ))}
    </Select>
  )
}