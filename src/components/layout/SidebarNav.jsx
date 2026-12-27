import { useMemo, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { Icon } from '../ui/Icon'
import { normalizeSearch } from '../../lib/search'
import { classHref, classLinks, globalModules, navClass, rootLinks } from './navLinks'

export function NavItem({ to, icon, label, end, onClick }) {
  return (
    <NavLink to={to} end={end} className={navClass()} onClick={onClick}>
      <span className="nav-link__icon">
        <Icon name={icon} size={17} />
      </span>
      <span className="truncate">{label}</span>
    </NavLink>
  )
}

const GROUP_DEFS = [
  { key: 'daily', label: 'المهام اليومية', icon: 'home' },
  { key: 'manager', label: 'مهام الأمين', icon: 'clipboard' },
  { key: 'reports', label: 'التقارير والتحليلات', icon: 'chart' },
  { key: 'content', label: 'التعليم والوسائل', icon: 'folder' },
  { key: 'settings', label: 'الإعدادات', icon: 'user' },
  { key: 'admin', label: 'إدارة المنصة', icon: 'church' },
]

/** Which group an already-filtered link belongs to. */
function groupKeyFor(to, isSuperAdmin) {
  const path = String(to || '')
  if (path.startsWith('/class/')) {
    const rest = path.replace(/^\/class\/\d+/, '') || '/'
    return ['/', '/boys', '/attendance', '/followup', '/visit-map'].includes(rest)
      ? 'daily'
      : 'manager'
  }
  if (path === '/subscription') return isSuperAdmin ? 'admin' : 'settings'
  const map = {
    '/': 'daily',
    '/people': 'daily',
    '/boys': 'daily',
    '/attendance': 'daily',
    '/followup': 'daily',
    '/visit-map': 'daily',
    '/visits': 'daily',
    '/tasks': 'daily',
    '/myTrip': 'daily',
    '/tokens': 'daily',
    '/groups': 'manager',
    '/teams': 'manager',
    '/teachers': 'manager',
    '/checks': 'manager',
    '/classes': 'manager',
    '/promotions': 'manager',
    '/notifications': 'manager',
    '/lessons': 'content',
    '/references': 'content',
    '/inventory': 'content',
    '/dashboard/boys': 'reports',
    '/dashboard/follow-up': 'reports',
    '/dashboard/teachers': 'reports',
    '/reveal': 'reports',
    '/birthdays': 'reports',
    '/churches': 'admin',
  }
  return map[path] || 'daily'
}

/**
 * The sidebar's searchable, collapsible groups. Important day-to-day work is
 * open at the top; management, content, reports and platform admin are folded
 * away until they are opened (or contain the current page).
 */
export function SidebarGroups({ search = '', classId = null, onNavigate }) {
  const auth = useAuth()
  const { pathname } = useLocation()
  const { classes = [], currentRole } = auth
  const [openMap, setOpenMap] = useState({})
  const multi = classes.length > 1
  const isSuper = auth.isSuperAdmin || auth.user?.role === 'super_admin'

  const links = useMemo(() => {
    const seen = new Set()
    const add = (list) =>
      (list || []).filter((item) => {
        if (!item?.to || seen.has(item.to)) return false
        seen.add(item.to)
        return true
      })

    const root = rootLinks({ ...auth, role: currentRole })
    let modules = []
    if (multi) {
      modules = globalModules(auth)
    } else if (classId) {
      modules = classLinks({ isManager: auth.isManager }).map((item) => ({
        ...item,
        to: classHref(classId, item.path),
      }))
    }
    if (!multi && auth.can.manageClasses(auth.user)) {
      modules.push({ to: '/classes', icon: 'list', label: 'الفصول' })
    }
    return [...add(root), ...add(modules)]
  }, [auth, currentRole, classId, multi])

  const query = normalizeSearch(search)
  const visible = query
    ? links.filter((item) => normalizeSearch(item.label).includes(query))
    : links
  const activeGroup = groupKeyFor(pathname, isSuper)
  const groups = GROUP_DEFS.map((group) => ({
    ...group,
    items: visible.filter((item) => groupKeyFor(item.to, isSuper) === group.key),
  })).filter((group) => group.items.length > 0)

  const isOpen = (key) =>
    Boolean(query) ||
    (openMap[key] ?? (key === 'daily' || key === 'manager' || key === activeGroup))

  const toggle = (key) =>
    setOpenMap((current) => ({ ...current, [key]: !isOpen(key) }))

  return (
    <div className="sidebar__groups">
      {!multi && classId && (
        <div className="sidebar__class">
          <div className="sidebar__class-name">{auth.classLabel(classId)}</div>
          {auth.classOf(classId)?.academic_year && (
            <div className="sidebar__class-year">
              {auth.classOf(classId).academic_year}
            </div>
          )}
        </div>
      )}

      {groups.length === 0 ? (
        <p className="sidebar__empty">مفيش نتائج بالاسم ده.</p>
      ) : (
        groups.map((group) => {
          const open = isOpen(group.key)
          return (
            <section className="sidebar__group" key={group.key}>
              <button
                type="button"
                className="sidebar__group-head"
                aria-expanded={open}
                onClick={() => toggle(group.key)}
              >
                <span className="sidebar__group-icon">
                  <Icon name={group.icon} size={15} />
                </span>
                <span className="sidebar__group-title">{group.label}</span>
                <span className="sidebar__group-count">{group.items.length}</span>
                <Icon
                  name="chevronDown"
                  size={14}
                  className={`sidebar__group-chevron${open ? ' is-open' : ''}`}
                />
              </button>
              {open && (
                <div className="sidebar__group-body">
                  {group.items.map((item) => (
                    <NavItem key={item.to} {...item} onClick={onNavigate} />
                  ))}
                </div>
              )}
            </section>
          )
        })
      )}
    </div>
  )
}

/** Global links — shown on every screen. */
export function RootNav({ onNavigate }) {
  const auth = useAuth()
  return (
    <div className="sidebar__section">
      <div className="sidebar__label">القائمة</div>
      {rootLinks({ ...auth, role: auth.currentRole }).map((l) => (
        <NavItem key={l.to} {...l} onClick={onNavigate} />
      ))}
    </div>
  )
}

/**
 * The multi-class login's modules (super admin, stage amin) — global routes,
 * each with its own class filter. No class is picked here: that lives inside
 * every page.
 */
export function GlobalNav({ onNavigate }) {
  const auth = useAuth()
  return (
    <div className="sidebar__section">
      <div className="sidebar__label">الوحدات</div>
      {globalModules(auth).map((l) => (
        <NavItem key={l.to} {...l} onClick={onNavigate} />
      ))}
    </div>
  )
}

/** The class-scoped group: overview / boys / attendance / servants / follow-up. */
export function ClassNav({ classId, onNavigate }) {
  const { isManager, classLabel, classOf, classes, allClassesLabel } = useAuth()
  const cls = classOf(classId)
  const multi = classes.length > 1

  return (
    <>
      {multi && (
        <NavLink to="/" className={navClass('nav-link nav-link--back')} end onClick={onNavigate}>
          <span className="nav-link__icon">
            <Icon name="chevronStart" size={15} />
          </span>
          {allClassesLabel}
        </NavLink>
      )}

      <div className="sidebar__class">
        <div className="sidebar__class-name">{classLabel(classId)}</div>
        {cls?.academic_year && <div className="sidebar__class-year">{cls.academic_year}</div>}
      </div>

      <div className="sidebar__section">
        <div className="sidebar__label">إدارة الفصل</div>
        {classLinks({ isManager }).map((l) => (
          <NavItem
            key={l.path}
            to={classHref(classId, l.path)}
            icon={l.icon}
            label={l.label}
            end={l.end}
            onClick={onNavigate}
          />
        ))}
      </div>
    </>
  )
}

/** Quick jump list, shown on the home screen. */
export function ClassesList({ onNavigate }) {
  const { classes, classReady } = useAuth()
  // One class = the jump list would be a single copy of the link above it.
  if (!classReady || classes.length < 2) return null

  return (
    <div className="sidebar__section">
      <div className="sidebar__label">الفصول</div>
      {classes.map((c) => (
        <NavItem key={c.id} to={`/class/${c.id}`} icon="list" label={c.name} onClick={onNavigate} />
      ))}
    </div>
  )
}
