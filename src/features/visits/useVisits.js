/**
 * useVisits — data hooks for the confession module.
 *
 * Reads are `useQuery` calls with primitive deps; writes live in their own
 * hooks so a screen never has to track a saving flag by hand.
 */

import { useCallback, useMemo, useState } from 'react'
import { useQuery } from '../../hooks'
import {
  PersonAPI,
  VisitAPI,
  VisitFatherAPI,
  VisitReqAPI,
  VisitSlotAPI,
} from '../../lib/endpoints'

/* ------------------------------------------------------------------ reads */
export function useVisitFathers() {
  return useQuery(() => VisitFatherAPI.list(), [])
}

export function useAvailableSlots(fatherId, date) {
  return useQuery(
    () => VisitSlotAPI.available({ fatherId, date }),
    [String(fatherId ?? ''), String(date ?? '')],
    { enabled: Boolean(fatherId && date) },
  )
}

export function useVisitSlots(fatherId, dateFrom, dateTo) {
  return useQuery(
    () => VisitSlotAPI.list({ fatherId, dateFrom, dateTo }),
    [String(fatherId ?? ''), dateFrom || '', dateTo || ''],
    { enabled: Boolean(fatherId) },
  )
}

export function useVisitRequests(
  { status = '', fatherId = '', personId = '', dateFrom = '', dateTo = '', mine } = {},
  { enabled = true } = {},
) {
  return useQuery(
    () =>
      VisitReqAPI.list({
        status: status || undefined,
        fatherId: fatherId || undefined,
        personId: personId || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        mine,
      }),
    [
      status,
      String(fatherId || ''),
      String(personId || ''),
      dateFrom,
      dateTo,
      mine === undefined ? '' : String(mine),
    ],
    { enabled },
  )
}

export function useVisits(
  { personId = '', fatherId = '', dateFrom = '', dateTo = '' } = {},
  { enabled = true } = {},
) {
  return useQuery(
    () =>
      VisitAPI.list({
        personId: personId || undefined,
        fatherId: fatherId || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      }),
    [String(personId || ''), String(fatherId || ''), dateFrom, dateTo],
    { enabled },
  )
}

export function useVisitOverview({ status = '', classId = '', days = 60 } = {}) {
  return useQuery(
    () =>
      VisitAPI.overview({
        status: status || undefined,
        classId: classId || undefined,
        days,
      }),
    [status, String(classId || ''), String(days)],
  )
}

const ROLE_HINTS = {
  BOY: 'ولد',
  TEACHER: 'خادم',
  ADMIN: 'أمين فصل',
  GENERAL_ADMIN: 'أمين مرحلة',
  ABONA: 'أبونا',
  ASSEST: 'سكرتيرة',
  ASSISTANT: 'سكرتيرة',
  INVENTORY_ASSISTANT: 'وسائل الإيضاح',
}

/**
 * One option per human in the church's `persons` table — including the ones
 * nobody assigned yet, so a person can be booked for confession before he is
 * filed under a class.
 */
export function usePersonOptions() {
  const { data } = useQuery(() => PersonAPI.directory(), [])
  return useMemo(
    () =>
      (data || []).map((row) => ({
        value: String(row.personId),
        label: row.fullName,
        hint: row.roles?.length
          ? row.roles.map((role) => ROLE_HINTS[role] || role).join(' · ')
          : 'بدون دور',
      })),
    [data],
  )
}

/* --------------------------------------------------------------- mutations */
function usePending() {
  const [pending, setPending] = useState('')
  const run = useCallback(async (key, action) => {
    setPending(key)
    try {
      return await action()
    } finally {
      setPending('')
    }
  }, [])
  return [pending, run]
}

/** Booking an appointment. */
export function useVisitBooking() {
  const [pending, run] = usePending()
  return {
    pending,
    book: (body) => run('book', () => VisitReqAPI.create(body)),
  }
}

/** Approve / reschedule / reject / cancel a request. */
export function useVisitActions() {
  const [pending, run] = usePending()
  return {
    pending,
    approve: (requestId, changes) => run('approve', () => VisitReqAPI.approve(requestId, changes)),
    reject: (requestId, reason) => run('reject', () => VisitReqAPI.reject(requestId, reason)),
    cancel: (requestId) => run('cancel', () => VisitReqAPI.cancel(requestId)),
  }
}

/** Create / edit / delete a confession record. */
export function useVisitLogActions() {
  const [pending, run] = usePending()
  return {
    pending,
    save: (body, visitId) =>
      run('save', () => (visitId ? VisitAPI.update(visitId, body) : VisitAPI.create(body))),
    remove: (visitId) => run('remove', () => VisitAPI.remove(visitId)),
  }
}

/** Appointment windows (the secretary's schedule screen). */
export function useVisitSlotActions() {
  const [pending, run] = usePending()
  return {
    pending,
    create: (body) => run('create', () => VisitSlotAPI.create(body)),
    update: (slotId, body) => run('update', () => VisitSlotAPI.update(slotId, body)),
    remove: (slotId) => run('remove', () => VisitSlotAPI.remove(slotId)),
  }
}
