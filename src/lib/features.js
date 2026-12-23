/**
 * features.js — the bridge between a SaaS plan and the UI.
 *
 * A plan lists feature keys (see `back_fasly/app/features/saas/catalog.py`).
 * This file maps a route to the feature that must be on for it to appear, so
 * the menu and the router hide the same doors the plan did not buy.
 */

/** Route segment -> plan feature key. */
const SEGMENT_FEATURE = {
  people: 'people',
  boys: 'people',
  teachers: 'people',
  attendance: 'attendance',
  followup: 'follow_up',
  'visit-map': 'follow_up',
  checks: 'follow_up',
  groups: 'groups',
  teams: 'teams',
  visits: 'visits',
  myTrip: 'trips',
  tasks: 'tasks',
  tokens: 'tokens',
  inventory: 'inventory',
  lessons: 'lessons',
  references: 'references',
  promotions: 'promotions',
  dashboard: 'dashboards',
  notifications: 'notifications',
  reveal: 'reveal',
  birthdays: 'birthdays',
}

/**
 * The feature that owns a route. `null` means the route is core (home, the
 * directory's own profile, churches, subscription…) and is never hidden.
 *
 * Handles absolute (`/dashboard/boys`), class-scoped (`/class/4/boys`) and
 * relative class module paths (`boys`).
 */
export function featureFor(pathOrTo) {
  const path = String(pathOrTo || '')
  const inClass = path.match(/^\/class\/\d+\/?([^/?#]*)/)
  const segment = inClass
    ? inClass[1]
    : path.replace(/^\//, '').split(/[/?#]/)[0]
  return SEGMENT_FEATURE[segment] ?? null
}

/** Does this plan feature allow the route? No feature means always allowed. */
export function routeAllowed(pathOrTo, hasFeature) {
  const key = featureFor(pathOrTo)
  if (!key) return true
  return hasFeature ? hasFeature(key) : true
}

/** Filter a nav list (`{ to }` or `{ path }`) by the plan's features. */
export function gateLinks(links, hasFeature) {
  if (typeof hasFeature !== 'function') return links
  return links.filter((link) => routeAllowed(link.to ?? link.path, hasFeature))
}
