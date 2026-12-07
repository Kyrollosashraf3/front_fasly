import { SKILLS } from '../../lib/constants'

/** A boy is filed by three names: his own, his father's, his grandfather's. */
export const NAME_PARTS = ['', '', '']

/**
 * The three boxes a stored name opens into. Whatever is left after the
 * father's name stays in the third box, so a four-word name round-trips
 * exactly instead of losing a word.
 */
export const splitName = (value) => {
  const parts = String(value || '').trim().split(/\s+/).filter(Boolean)
  return [parts[0] ?? '', parts[1] ?? '', parts.slice(2).join(' ')]
}

export const joinName = (parts) =>
  parts.map((part) => String(part || '').trim().replace(/\s+/g, ' ')).filter(Boolean).join(' ')

export const EMPTY = {
  name_parts: NAME_PARTS,
  // No default: the type (ولد/بنت) must be picked explicitly on a new boy.
  gender: '',
  classId: '',
  teacherAssignmentId: '',
  birthDate: '',
  phone: '',
  phone2: '',
  zone: '',
  address: '',
  fatherName: '',
  nationalId: '',
  skills: [],
  custom: '',
  note: '',
  issueFlag: false,
  lastVisitDate: '',
}

/** Strip blanks so PATCH sends only what actually changed. */
const compact = (obj) =>
  Object.fromEntries(
    Object.entries(obj).filter(([, v]) => v !== '' && v !== null && v !== undefined),
  )

/** The form state a boy's record maps onto (or a blank one for a new boy). */
export function formStateFor(boy, defaultClassId, classes) {
  if (!boy)
    return {
      ...EMPTY,
      name_parts: [...NAME_PARTS],
      classId: String(defaultClassId ?? classes[0]?.id ?? ''),
      churchId: '',
    }

  return {
    ...EMPTY,
    ...Object.fromEntries(Object.keys(EMPTY).map((k) => [k, boy[k] ?? EMPTY[k]])),
    name_parts: splitName(boy.fullName),
    classId: String(boy.classId ?? ''),
    churchId: String(classes.find((item) => item.id === boy.classId)?.church_id ?? ''),
    teacherAssignmentId:
      boy.teacherAssignmentId != null ? String(boy.teacherAssignmentId) : '',
    birthDate: boy.birthDate || '',
    phone: boy.phone || '',
    phone2: boy.phone2 || '',
    zone: boy.zone || '',
    address: boy.address || '',
    fatherName: boy.fatherName || '',
    nationalId: boy.nationalId || '',
    skills: Array.isArray(boy.skills) ? boy.skills.filter((s) => SKILLS.includes(s)) : [],
    custom: Array.isArray(boy.skills)
      ? boy.skills.filter((s) => !SKILLS.includes(s)).join('، ')
      : '',
    note: boy.note || '',
    issueFlag: Boolean(boy.issueFlag),
    lastVisitDate: boy.lastVisitDate || '',
  }
}

/** Client-side validation; returns an errors object (empty when valid). */
export function validateBoy(form, isEdit = false) {
  const next = {}
  const parts = form.name_parts.map((part) => String(part || '').trim())
  if (!parts[0]) next.name_0 = 'اكتب اسم الولد.'
  // The three parts are what a new boy is filed by. A boy already on file may
  // keep the two-word name he was entered with years ago.
  if (!isEdit && !parts[1]) next.name_1 = 'اكتب اسم الأب.'
  if (!isEdit && !parts[2]) next.name_2 = 'اكتب اسم الجد.'
  if (!form.gender) next.gender = 'اختر النوع.'
  if (!form.classId) next.classId = 'اختر الفصل.'
  if (form.birthDate && form.birthDate > new Date().toISOString().slice(0, 10))
    next.birthDate = 'تاريخ الميلاد مش ممكن يكون في المستقبل.'
  return next
}

/** The shared person fields (a `/persons` create or patch body). */
export function boyPersonPayload(form) {
  const { custom, name_parts } = form
  // The typed «أخرى» skill lives inside the same `skills` array.
  const customText = custom.trim()
  const skillsOut = [...form.skills]
  if (customText)
    skillsOut.push(...customText.split('،').map((s) => s.trim()).filter(Boolean))

  return compact({
    fullName: joinName(name_parts),
    gender: form.gender,
    birthDate: form.birthDate || null,
    phone: form.phone.trim(),
    phone2: form.phone2.trim(),
    zone: form.zone.trim(),
    address: form.address.trim(),
    fatherName: form.fatherName || null,
    nationalId: form.nationalId.trim(),
    skills: skillsOut,
    note: form.note.trim(),
    issueFlag: Boolean(form.issueFlag),
  })
}

/** The assignment fields (class + responsible servant). */
export function boyAssignmentPayload(form, { assignTeacher = true } = {}) {
  const out = { classId: Number(form.classId) || null }
  if (assignTeacher) out.teacherAssignmentId = form.teacherAssignmentId || null
  return out
}
