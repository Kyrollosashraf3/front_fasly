import { SKILLS } from '../../lib/constants'

export const EMPTY = {
  fullName: '',
  phone: '',
  phone2: '',
  birthDate: '',
  zone: '',
  address: '',
  location: '',
  fatherName: '',
  skills: [],
  custom: '',
  classId: '',
  churchId: '',
  lastVisitDate: '',
  note: '',
}

export const compact = (obj) =>
  Object.fromEntries(
    Object.entries(obj).filter(([, v]) => v !== '' && v !== null && v !== undefined),
  )

/** Form values for a teacher (or a blank form) — also used as the dirty baseline. */
export function formStateFor(teacher, defaultClassId, classes) {
  if (!teacher) {
    return { ...EMPTY, classId: String(defaultClassId ?? classes[0]?.id ?? '') }
  }
  return {
    fullName: teacher.fullName,
    phone: teacher.phone || '',
    phone2: teacher.phone2 || '',
    birthDate: teacher.birthDate || '',
    zone: teacher.zone || '',
    address: teacher.address || '',
    location: teacher.location || '',
    fatherName: teacher.fatherName || '',
    skills: Array.isArray(teacher.skills)
      ? teacher.skills.filter((s) => SKILLS.includes(s))
      : [],
    custom: Array.isArray(teacher.skills)
      ? teacher.skills.filter((s) => !SKILLS.includes(s)).join('، ')
      : '',
    classId: teacher.classId == null ? '' : String(teacher.classId),
    lastVisitDate: teacher.lastVisitDate || '',
    note: teacher.note || '',
  }
}

/** Request body for create/update: blanks dropped, custom skills merged in. */
export function buildPayload(form) {
  const { custom, classId, ...rest } = form
  delete rest.churchId
  // The typed «أخرى» skill lives inside the same `skills` array.
  const customText = custom.trim()
  const skillsOut = [...form.skills]
  if (customText)
    skillsOut.push(
      ...customText.split('،').map((s) => s.trim()).filter(Boolean),
    )

  const payload = compact({
    ...rest,
    fullName: form.fullName.trim(),
    lastVisitDate: form.lastVisitDate || null,
    note: form.note.trim(),
    phone: form.phone.trim(),
    phone2: form.phone2.trim(),
    zone: form.zone.trim(),
    address: form.address.trim(),
    location: form.location.trim(),
    skills: skillsOut,
  })
  // "" means "clear it" - PATCH only obeys an explicit null, and compact
  // would drop the key entirely.
  payload.fatherName = form.fatherName || null
  // A servant may sit outside every class: empty (or "بدون فصل") is sent as
  // null - the backend decides who is allowed that (super admin only).
  payload.classId = classId === '' ? null : Number(classId)
  return payload
}
