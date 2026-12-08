/**
 * useInventory — data hooks for the teaching-aids store.
 *
 * Reads are `useQuery` calls with primitive deps. Writes are grouped by the
 * thing they change (store, requests, issues) and each exposes its own pending
 * flag, so a card can disable itself without blocking the page.
 */

import { useCallback, useMemo, useState } from 'react'
import { useQuery } from '../../hooks'
import {
  DirectoryAPI,
  InvCategoryAPI,
  InvIssueAPI,
  InvItemAPI,
  InvLocationAPI,
  InvRequestAPI,
  InventoryAPI,
} from '../../lib/endpoints'

/* ------------------------------------------------------------------ reads */
export function useInvCategories() {
  return useQuery(() => InvCategoryAPI.list(), [])
}

/** أماكن التخزين (رف / دولاب / مخزن فرعي). */
export function useInvLocations() {
  return useQuery(() => InvLocationAPI.list(), [])
}

export function useInvItems({ q = '', categoryId = '', lowStock = false, availableOnly = false } = {}) {
  return useQuery(
    () =>
      InvItemAPI.list({
        q: q || undefined,
        categoryId: categoryId || undefined,
        lowStock: lowStock || undefined,
        availableOnly: availableOnly || undefined,
      }),
    [q, String(categoryId || ''), String(lowStock), String(availableOnly)],
  )
}

export function useInvRequests(
  { status = '', mine, dateFrom = '', dateTo = '' } = {},
  { enabled = true } = {},
) {
  return useQuery(
    () =>
      InvRequestAPI.list({
        status: status || undefined,
        mine,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      }),
    [status, mine === undefined ? '' : String(mine), dateFrom, dateTo],
    { enabled },
  )
}

export function useInvIssues(
  { personId = '', requestId = '', dateFrom = '', dateTo = '' } = {},
  { enabled = true } = {},
) {
  return useQuery(
    () =>
      InvIssueAPI.list({
        personId: personId || undefined,
        requestId: requestId || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      }),
    [String(personId || ''), String(requestId || ''), dateFrom, dateTo],
    { enabled },
  )
}

export function useInvOutstanding(
  { personId = '', itemId = '', overdue = false, mine } = {},
  { enabled = true } = {},
) {
  return useQuery(
    () =>
      InventoryAPI.outstanding({
        personId: personId || undefined,
        itemId: itemId || undefined,
        overdue: overdue || undefined,
        mine,
      }),
    [String(personId || ''), String(itemId || ''), String(overdue), mine === undefined ? '' : String(mine)],
    { enabled },
  )
}

export function useInvSummary({ enabled = true } = {}) {
  return useQuery(() => InventoryAPI.summary(), [], { enabled })
}

export function useInvMovements(
  { itemId = '', type = '', dateFrom = '', dateTo = '' } = {},
  { enabled = true } = {},
) {
  return useQuery(
    () =>
      InventoryAPI.movements({
        itemId: itemId || undefined,
        type: type || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      }),
    [String(itemId || ''), type, dateFrom, dateTo],
    { enabled },
  )
}

/** Servants (people) who can receive items — one option per human. */
export function useTeacherOptions() {
  const { data } = useQuery(() => DirectoryAPI.teachers(), [])
  return useMemo(() => {
    const seen = new Set()
    const options = []
    for (const row of data || []) {
      if (row.personId == null || seen.has(row.personId)) continue
      seen.add(row.personId)
      options.push({
        value: String(row.personId),
        label: row.fullName,
        hint: row.className || '',
      })
    }
    return options
  }, [data])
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

/** Items, categories, stock-in, adjustments and write-offs. */
export function useInvStoreActions() {
  const [pending, run] = usePending()
  return {
    pending,
    createItem: (body) => run('item', () => InvItemAPI.create(body)),
    updateItem: (itemId, body) => run('item', () => InvItemAPI.update(itemId, body)),
    removeItem: (itemId) => run('item', () => InvItemAPI.remove(itemId)),
    stockIn: (body) => run('stock', () => InvItemAPI.stockIn(body)),
    adjust: (itemId, body) => run('adjust', () => InvItemAPI.adjust(itemId, body)),
    writeOff: (itemId, body) => run('writeoff', () => InvItemAPI.writeOff(itemId, body)),
    createLocation: (body) => run('location', () => InvLocationAPI.create(body)),
    updateLocation: (locationId, body) =>
      run('location', () => InvLocationAPI.update(locationId, body)),
    removeLocation: (locationId) =>
      run('location', () => InvLocationAPI.remove(locationId)),
    createCategory: (name) => run('category', () => InvCategoryAPI.create(name)),
    updateCategory: (categoryId, name) =>
      run('category', () => InvCategoryAPI.update(categoryId, name)),
    removeCategory: (categoryId) => run('category', () => InvCategoryAPI.remove(categoryId)),
  }
}

/** Placing and answering requests. */
export function useInvRequestActions() {
  const [pending, run] = usePending()
  return {
    pending,
    create: (body) => run('create', () => InvRequestAPI.create(body)),
    approve: (requestId, lines) => run('approve', () => InvRequestAPI.approve(requestId, lines)),
    reject: (requestId, reason) => run('reject', () => InvRequestAPI.reject(requestId, reason)),
    cancel: (requestId) => run('cancel', () => InvRequestAPI.cancel(requestId)),
    close: (requestId) => run('close', () => InvRequestAPI.close(requestId)),
  }
}

/** Handing items over, taking them back, undoing a wrong handover. */
export function useInvIssueActions() {
  const [pending, run] = usePending()
  return {
    pending,
    create: (body) => run('issue', () => InvIssueAPI.create(body)),
    returnLines: (issueId, body) => run('return', () => InvIssueAPI.returnLines(issueId, body)),
    void: (issueId, reason) => run('void', () => InvIssueAPI.void(issueId, reason)),
  }
}
