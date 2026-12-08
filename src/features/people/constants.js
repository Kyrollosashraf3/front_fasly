/** The roles a person may be assigned from the people screens. */
export const ASSIGNABLE_ROLES = [
  { value: 'user', label: 'ولد' },
  { value: 'teacher', label: 'خادم' },
  { value: 'admin', label: 'أمين فصل' },
  { value: 'general_admin', label: 'أمين مرحلة' },
  // Church-wide roles: they belong to the church, not to one class.
  { value: 'assistant', label: 'سكرتيرة', noClass: true },
  { value: 'inventory_assistant', label: 'خادم وسائل الإيضاح', noClass: true },
  // أبونا: السوبر أدمن بس اللي بيختاره، ومن حساب أبونا موجود في نفس الكنيسة.
  { value: 'abona', label: 'أبونا', noClass: true, superAdminOnly: true },
]

/** Whether an assignment in this role must name a class. */
export const roleNeedsClass = (value) =>
  !ASSIGNABLE_ROLES.some((option) => option.value === value && option.noClass)

/** Whether the role may be assigned to several classes in one go. */
export const roleIsMultiClass = (value) => value === 'general_admin'

/** The options a given login may pick (أبونا for the platform owner only). */
export const assignableRolesFor = (isSuperAdmin) =>
  ASSIGNABLE_ROLES.filter((option) => !option.superAdminOnly || isSuperAdmin)
