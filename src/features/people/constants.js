/** The roles a person may be assigned from the people screens. */
export const ASSIGNABLE_ROLES = [
  { value: 'user', label: 'ولد' },
  { value: 'teacher', label: 'خادم' },
  { value: 'admin', label: 'أمين فصل' },
  { value: 'general_admin', label: 'أمين مرحلة' },
  // Church-wide roles: they belong to the church, not to one class.
  { value: 'assistant', label: 'سكرتيرة', noClass: true },
  { value: 'inventory_assistant', label: 'خادم وسائل الإيضاح', noClass: true },
]

/** Whether an assignment in this role must name a class. */
export const roleNeedsClass = (value) =>
  !ASSIGNABLE_ROLES.some((option) => option.value === value && option.noClass)
