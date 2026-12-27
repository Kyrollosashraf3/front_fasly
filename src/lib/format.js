/**
 * format.js — dates, ages and numbers for an Arabic (Egyptian) UI.
 * Dates stay ISO (YYYY-MM-DD) on the wire and are only formatted for display.
 */

const AR_MONTHS = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
]

const AR_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']

export const pad = (n) => String(n).padStart(2, '0')

/** `Date` | ISO string -> `YYYY-MM-DD` (what the API expects). */
export function toISO(value) {
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export const todayISO = () => toISO(new Date())

/** Most recent Friday on or before `from` — the day the app records for. */
export function lastFridayISO(from = new Date()) {
  const d = new Date(from)
  d.setHours(12, 0, 0, 0)
  const delta = (d.getDay() - 5 + 7) % 7
  d.setDate(d.getDate() - delta)
  return toISO(d)
}

function parseISO(value) {
  if (value instanceof Date) return value
  if (!value) return null
  // Date-only strings must be read as local time, not UTC.
  const str = String(value)
  const d = /^\d{4}-\d{2}-\d{2}$/.test(str) ? new Date(`${str}T12:00:00`) : new Date(str)
  return Number.isNaN(d.getTime()) ? null : d
}

/** `2026-10-02` -> `الجمعة 2 أكتوبر 2026`. */
export function formatDate(value, { withDay = true } = {}) {
  const d = parseISO(value)
  if (!d) return '—'
  const day = withDay ? `${AR_DAYS[d.getDay()]}، ` : ''
  return `${day}${d.getDate()} ${AR_MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

/** `2026-10-02` -> `2 أكتوبر` (compact, for tables). */
export function formatShort(value) {
  const d = parseISO(value)
  if (!d) return '—'
  return `${d.getDate()} ${AR_MONTHS[d.getMonth()].slice(0, 6)}`
}

export function formatDateTime(value) {
  const d = parseISO(value)
  if (!d) return '—'
  return `${formatDate(d)} — ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Age from a birth date, evaluated today. Returns null when unknown. */
export function calcAge(birthDate) {
  const b = parseISO(birthDate)
  if (!b) return null
  const now = new Date()
  let age = now.getFullYear() - b.getFullYear()
  const m = now.getMonth() - b.getMonth()
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age -= 1
  return age >= 0 ? age : null
}

/** Timestamp (ms) -> "10:32" — the clock of the last auto-save. */
export function formatClock(timestamp) {
  const d = new Date(timestamp)
  if (Number.isNaN(d.getTime())) return '—'
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export const formatPercent = (value, digits = 0) =>
  value === null || value === undefined || Number.isNaN(Number(value))
    ? '—'
    : `${Number(value).toFixed(digits)}%`

export const num = (value) =>
  value === null || value === undefined ? '0' : String(value)

/** "مينا فؤاد حنا" -> "م ف ح" (avatar initials, max 2 letters). */
export function initials(name) {
  if (!name) return '؟'
  const parts = String(name).trim().split(/\s+/).filter(Boolean)
  const first = parts[0]?.[0] || ''
  const last = parts.length > 1 ? parts[parts.length - 1][0] : ''
  return (first + last) || first || '؟'
}

/** Basename of a map link / WhatsApp deep link — shown, not the whole URL. */
export function shortLink(url) {
  if (!url) return ''
  return String(url).replace(/^https?:\/\//, '').slice(0, 48)
}

export function plural(n, { one, few, many }) {
  if (n === 1) return one
  if (n === 2) return few
  return many ?? one
}

/** Egyptian-colloquial counts used across empty states: "3 أولاد". */
/** Coptic (martyr) year label: ``2026/2027`` -> ``1743``; ``1743`` stays ``1743``. */
export function copticYearLabel(name) {
  const text = String(name ?? '').trim()
  const range = text.match(/^(\d{4})\s*\/\s*(\d{4})$/)
  if (range) return String(Number(range[1]) - 283)
  return text
}

export const boysWord = (n) => (n === 1 ? 'ولد' : 'أولاد')
export const servantWord = (n) => (n === 1 ? 'خادم' : 'خدام')

/**
 * Time of day from an API clock ("16:00:00" / "16:00") -> "4:00 م".
 * Kept separate from `formatDateTime`: appointment screens show the clock alone.
 */
export function formatTime(value) {
  if (!value) return '—'
  const [hours, minutes] = String(value).split(':').map(Number)
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return '—'
  const suffix = hours < 12 ? 'ص' : 'م'
  const h12 = hours % 12 || 12
  return `${h12}:${pad(minutes)} ${suffix}`
}

/** "16:00:00" -> 960 (minutes since midnight). */
export function timeToMinutes(value) {
  if (!value) return null
  const [hours, minutes] = String(value).split(':').map(Number)
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return null
  return hours * 60 + minutes
}

/** 965 -> "16:05" (what the API expects). */
export function minutesToTime(total) {
  const safe = Math.max(0, Math.min(23 * 60 + 59, Math.round(total)))
  return `${pad(Math.floor(safe / 60))}:${pad(safe % 60)}`
}

/** End of an appointment: start clock + duration -> "4:25 م". */
export function formatTimeEnd(value, minutes) {
  const start = timeToMinutes(value)
  if (start == null) return '—'
  return formatTime(minutesToTime(start + Number(minutes || 0)))
}

/** "12 قطعة" — a stock quantity with its unit, LTR so digits read correctly. */
export function qtyWithUnit(qty, unit = '') {
  return `${num(qty)}${unit ? ` ${unit}` : ''}`
}

/** "منذ 5 أيام" / "منذ يوم" — days since a date or count. */
export function daysAgoText(days) {
  if (days === null || days === undefined) return '—'
  if (days <= 0) return 'النهاردة'
  if (days === 1) return 'منذ يوم'
  if (days === 2) return 'منذ يومين'
  return `منذ ${days} أيام`
}

/** "متأخر من 5 أيام" for an outstanding loan. */
export function overdueText(days) {
  const text = daysAgoText(days)
  return text === '—' ? 'متأخر' : `متأخر ${text.replace('منذ ', 'من ')}`
}

/* --------------------------------------------------------- lessons (فقرات) */

/** ISO weekday (الاثنين=1 … الأحد=7) -> its Arabic name. */
export const WEEKDAY_NAMES = {
  1: 'الاثنين',
  2: 'الثلاثاء',
  3: 'الأربعاء',
  4: 'الخميس',
  5: 'الجمعة',
  6: 'السبت',
  7: 'الأحد',
}

export const weekdayName = (weekday) => WEEKDAY_NAMES[Number(weekday)] || '—'

/** `2026-12-11` -> `الجمعة 11 ديسمبر` (no year, for week cards). */
export function formatDayShort(value) {
  const d = parseISO(value)
  if (!d) return '—'
  return `${AR_DAYS[d.getDay()]} ${d.getDate()} ${AR_MONTHS[d.getMonth()]}`
}

/** `15` -> `15 دقيقة` / `دقيقتين` / `دقيقة واحدة`. */
export function formatMinutes(minutes) {
  if (minutes === null || minutes === undefined || minutes === '') return '—'
  const n = Number(minutes)
  if (Number.isNaN(n)) return '—'
  if (n === 1) return 'دقيقة واحدة'
  if (n === 2) return 'دقيقتين'
  if (n <= 10) return `${n} دقايق`
  return `${n} دقيقة`
}

/** `2026-12-11` + n -> the ISO day n days later (or earlier for a negative n). */
export function addDaysISO(value, days) {
  const d = parseISO(value)
  if (!d) return ''
  d.setDate(d.getDate() + Number(days || 0))
  return toISO(d)
}

/** The Saturday that starts the week containing `from`. */
export function weekStartISO(from = new Date()) {
  const d = new Date(from)
  d.setHours(12, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 1) % 7))
  return toISO(d)
}

/** The Friday that ends the week containing `from`. */
export function weekEndISO(from = new Date()) {
  return addDaysISO(weekStartISO(from), 6)
}

/** The next Friday on or after `from` - the Sunday-school day to open on. */
export function nextFridayISO(from = new Date()) {
  const d = new Date(from)
  d.setHours(12, 0, 0, 0)
  return addDaysISO(toISO(d), (5 - d.getDay() + 7) % 7)
}

/** The next Friday, counting today when it already is Friday. */
export function nextMeetingISO(from = new Date()) {
  const d = new Date(from)
  d.setHours(12, 0, 0, 0)
  d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7))
  return toISO(d)
}

/**
 * WhatsApp deep link for a local phone number.
 *
 * The backend validates Egyptian numbers and stores them as "01xxxxxxxxx", so
 * the country code (20) is prepended here. Returns null when the number is
 * missing or too short to be dialled.
 */
export function waLink(phone) {
  const digits = String(phone ?? '').replace(/\D/g, '')
  if (digits.length < 10) return null

  let international = digits
  if (international.startsWith('00')) international = international.slice(2)
  else if (international.startsWith('0')) international = `20${international.slice(1)}`
  else if (!international.startsWith('20')) international = `20${international}`

  return `https://wa.me/${international}`
}
