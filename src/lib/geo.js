/**
 * geo.js — the browser's GPS, plus the two small questions the screens ask
 * about a row's coordinates.
 *
 * The server never guesses a phone's position: the client reads it here and
 * posts the two numbers. Every error becomes an Arabic `Error.message`, so a
 * caller can simply `toast.error(err.message)`.
 */

const isFiniteNumber = (value) =>
  value !== null &&
  value !== undefined &&
  value !== '' &&
  Number.isFinite(Number(value))

/** Does this boy / house already carry a usable point? */
export function hasCoordinates(row) {
  return Boolean(row) && isFiniteNumber(row.latitude) && isFiniteNumber(row.longitude)
}

/** Google Maps link for a raw point (used by the profile and the map popups). */
export function mapsUrl(latitude, longitude) {
  return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`
}

/**
 * Ask the browser for the current position.
 *
 * Resolves to `{ latitude, longitude, accuracy }`. A missing API, a denied
 * permission, an unavailable fix and a timeout all reject with an Arabic
 * message; `err.code` is still readable for callers that care.
 */
export function getCurrentPosition(options = {}) {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('المتصفح لا يدعم خدمة تحديد الموقع.'))
      return
    }

    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
        }),
      (error) => {
        const messages = {
          1: 'تم رفض السماح بالوصول للموقع. افتح صلاحية الموقع من إعدادات المتصفح.',
          2: 'معلومات الموقع غير متوفرة حاليًا.',
          3: 'انتهت مهلة طلب الموقع. جرّب تاني.',
        }
        const failure = new Error(messages[error?.code] || 'فشل تحديد الموقع.')
        failure.code = error?.code
        reject(failure)
      },
      {
        enableHighAccuracy: true,
        timeout: 20000,
        maximumAge: 30000,
        ...options,
      },
    )
  })
}
