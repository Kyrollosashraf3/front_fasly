/**
 * navLinks.js — the navigation model, shared by the desktop sidebar and the
 * mobile bottom bar so the two surfaces can never drift apart.
 *
 * Everything here is plain data; the callers decide how to render it
 * (`NavItem` in Sidebar.jsx, `SheetLink` in BottomBar.jsx).
 */

import { ROLES, roleOf } from '../../lib/roles'
import { gateLinks } from '../../lib/features'

/**
 * The people screen is «الشعب» for the church-wide logins and «ولادي» for one
 * who only answers for a class or a stage.
 */
export function peopleLabel(user, role) {
  const key = role || roleOf(user)
  return key === ROLES.SUPER_ADMIN || key === ROLES.ABONA ? 'الشعب' : 'ولادي'
}

/**
 * Top-level links, already filtered by role. `auth` is the AuthContext value.
 *
 * The class catalogue is only linked when there is a choice to make: an amin,
 * a servant or a boy belongs to exactly one class, so `/` would just repeat
 * that class's title — he starts on the class itself instead. A super admin and
 * a stage amin both see several classes, so they get the picker.
 */
export function rootLinks({ user, isBoy, can, role, hasFeature }) {
  const links = []
  const key = role || roleOf(user)
  // The secretary and the teaching-aids keeper get their own short menu: the
  // boys, the groups, the teams and the performance sheets are not their work.
  const focused =
    key === ROLES.ASSISTANT || key === ROLES.INVENTORY_ASSISTANT
  // The church father reads reports and the confessions; the operational
  // modules are his overview, never his management screens.
  const abona = key === ROLES.ABONA

  // الرئيسية تحت كل الحسابات: حتى صاحب الفصل الواحد بيرجع للصفحة اللي فيها
  // وحداته، مش للسوبر أدمن بس.
  links.push({ to: '/', icon: 'home', label: 'الرئيسية', end: true })

  if (!isBoy && !focused) {
    links.push({ to: '/people', icon: 'groups', label: peopleLabel(user, role) })
    if (!abona) {
      links.push({ to: '/groups', icon: 'groups', label: 'مجموعة افتقاد' })
      links.push({ to: '/teams', icon: 'grid', label: 'الفرق' })
    }
    if (can.seeTrips(user)) {
      // Boy trips and servant trips are one module; the page switches between
      // them with a tab, so there is one door, not two.
      links.push({
        to: '/myTrip',
        icon: 'calendar',
        label: abona ? 'تحليل الرحلات' : 'رحلتي',
      })
    }
    if (can.seeTasks(user)) {
      links.push({
        to: '/tasks',
        icon: 'trophy',
        label: abona ? 'تحليل المسابقات' : 'المسابقات',
      })
    }
    if (can.seeTokens && can.seeTokens(user)) {
      links.push({ to: '/tokens', icon: 'gift', label: 'الطايو' })
    }
    if (!abona) {
      links.push({ to: '/reveal', icon: 'sparkles', label: 'اكشفلي' })
      links.push({ to: '/birthdays', icon: 'gift', label: 'أعياد الميلاد' })
    }
  }

  if (can.bookVisit(user)) {
    links.push({
      to: '/visits',
      icon: 'calendar',
      label: abona || key === ROLES.ASSISTANT ? 'المواعيد والاعترافات' : 'الاعتراف',
    })
  }
  if (can.seeInventory(user)) {
    links.push({ to: '/inventory', icon: 'grid', label: 'وسائل الإيضاح' })
  }
  if (can.seeMyMissions(user)) {
    links.push({ to: '/lessons', icon: 'clipboard', label: 'الفقرات' })
  }
  if (can.seeReferences(user)) {
    links.push({ to: '/references', icon: 'folder', label: 'مراجع' })
  }
  if (can.runPromotions(user)) {
    links.push({ to: '/promotions', icon: 'refresh', label: 'الترقية السنوية' })
  }

  if (can.seeBoysDashboard(user)) {
    links.push({ to: '/dashboard/boys', icon: 'chart', label: 'أداء الأولاد' })
  }
  if (can.seeFollowUpPerformance(user)) {
    links.push({ to: '/dashboard/follow-up', icon: 'heart', label: 'أداء الافتقاد' })
  }
  if (can.seeTeachersDashboard(user)) {
    links.push({ to: '/dashboard/teachers', icon: 'star', label: 'أداء الخدام' })
  }
  if (can.sendNotifications(user)) {
    links.push({ to: '/notifications', icon: 'bell', label: 'إرسال إشعار' })
  }
  if (user?.role === 'super_admin') {
    links.push({ to: '/churches', icon: 'church', label: 'إدارة الكنائس' })
  }
  if (
    [ROLES.ADMIN, ROLES.GENERAL_ADMIN, ROLES.ABONA, ROLES.SUPER_ADMIN].includes(key)
  ) {
    links.push({
      to: '/subscription',
      icon: 'star',
      label: key === ROLES.SUPER_ADMIN ? 'الباقات والاشتراكات' : 'الاشتراك',
    })
  }

  return gateLinks(links, hasFeature)
}

/**
 * Class-scoped links, `path` relative to `/class/:id`.
 * Servant-only entries are dropped for a boy login.
 */
export function classLinks({ isManager }) {
  const links = [
    { path: '', label: 'نظرة عامة', icon: 'home', end: true },
    { path: 'boys', label: 'بيانات الأولاد', icon: 'boys' },
    { path: 'attendance', label: 'الحضور', icon: 'calendar' },
  ]

  if (isManager) {
    links.push({ path: 'teachers', label: 'الخدام', icon: 'servant' })
    links.push({ path: 'checks', label: 'متابعة الخدام', icon: 'clipboard' })
  }

  links.push({ path: 'followup', label: 'الافتقاد', icon: 'heart' })
  links.push({ path: 'visit-map', label: 'خريطة الافتقاد', icon: 'navigate' })
  return links
}

/**
 * The "modules" grid shown on the home page and in the phone's quick sheets.
 * Each entry is class-scoped (`path` relative to `/class/:id`).
 */
export function classModules({ can, user, hasFeature }) {
  const mods = [
    { path: '', icon: 'home', label: 'نظرة عامة', desc: 'ملخص الفصل', end: true },
    can.writeBoys(user) && {
      path: 'boys',
      icon: 'boys',
      label: 'بيانات الأولاد',
      desc: 'سجل الأولاد وبياناتهم',
    },
    can.writeAttendance(user) && {
      path: 'attendance',
      icon: 'calendar',
      label: 'الحضور',
      desc: 'حضور الاجتماع والقداس',
    },
    can.writeFollowUp(user) && {
      path: 'followup',
      icon: 'heart',
      label: 'الافتقاد',
      desc: 'متابعة الأولاد والاتصال بهم',
    },
    can.writeFollowUp(user) && {
      path: 'visit-map',
      icon: 'navigate',
      label: 'خريطة الافتقاد',
      desc: 'مسار زيارة بيوت الأولاد',
    },
  ].filter(Boolean)

  if (can.seeServants(user)) {
    mods.push({ path: 'teachers', icon: 'servant', label: 'الخدام', desc: 'بيانات خدام الفصل' })
  }
  if (can.seeChecks(user)) {
    mods.push({ path: 'checks', icon: 'clipboard', label: 'متابعة الخدام', desc: 'تقييم الخدام أسبوعيًا' })
  }

  return gateLinks(mods, hasFeature)
}

/**
 * The multi-class login's modules — global routes, each with its own class
 * filter. No class is picked here: that lives inside every page. A super admin
 * filters across the church's classes, a stage amin across his own group.
 */
export function globalModules({ can, user, allClassesLabel, hasFeature }) {
  return gateLinks([
    can.manageClasses(user) && { to: '/classes', icon: 'list', label: 'الفصول', desc: 'إدارة الفصول الدراسية' },
    can.writeAttendance(user) && { to: '/attendance', icon: 'calendar', label: 'الحضور', desc: 'حضور جمعة الأسبوع' },
    can.writeFollowUp(user) && { to: '/followup', icon: 'heart', label: 'الافتقاد', desc: 'متابعة الأولاد' },
    can.writeFollowUp(user) && { to: '/visit-map', icon: 'navigate', label: 'خريطة الافتقاد', desc: 'مسار زيارة البيوت' },
    can.seeServants(user) && { to: '/teachers', icon: 'servant', label: 'دليل الخدام', desc: 'كل الخدام' },
    can.seeChecks(user) && { to: '/checks', icon: 'clipboard', label: 'متابعة الخدام', desc: 'تقييم الخدام أسبوعيًا' },
    can.seeReferences(user) && { to: '/references', icon: 'folder', label: 'مراجع', desc: 'فولدرات وملفات حسب الفصول' },
    can.seeTokens(user) && { to: '/tokens', icon: 'gift', label: 'الطايو', desc: 'محافظ الأولاد وطايو الفرق ورصيد الفصل' },
    can.runPromotions(user) && { to: '/promotions', icon: 'refresh', label: 'الترقية السنوية', desc: 'ترقية الأولاد وإقفال تعيينات الخدام' },
  ].filter(Boolean), hasFeature)
}

/**
 * The "تحليل" (analytics) modules — global routes, no class in the URL.
 * Boys performance is open to any staff member; servants performance and the
 * reveal picker follow their own permission.
 */
export function analyticsModules({ can, user, hasFeature }) {
  const out = []
  if (can.seeBoysDashboard(user)) {
    out.push({ to: '/dashboard/boys', icon: 'chart', label: 'أداء الأولاد', desc: 'مؤشرات الحضور والمواظبة' })
  }
  if (can.seeFollowUpPerformance(user)) {
    out.push({ to: '/dashboard/follow-up', icon: 'heart', label: 'أداء الافتقاد', desc: 'نسب الافتقاد وأداء الخدام' })
  }
  if (can.seeTeachersDashboard(user)) {
    out.push({ to: '/dashboard/teachers', icon: 'star', label: 'أداء الخدام', desc: 'متابعة أداء الخدام' })
  }
  if (can.seeReveal(user)) {
    out.push({ to: '/reveal', icon: 'sparkles', label: 'اكشفلي', desc: 'اختيار عشوائي للأولاد' })
  }
  if (can.seeBirthdays(user)) {
    out.push({ to: '/birthdays', icon: 'gift', label: 'أعياد الميلاد', desc: 'مناسبات الشهر القادم' })
  }
  return gateLinks(out, hasFeature)
}

/** Account links — identical everywhere they appear. */
export const accountLinks = [{ to: '/profile', icon: 'user', label: 'الحساب' }]

/**
 * The whole app as one grid — what the phone's menu sheet and the home screen
 * both show, so the two can never offer a different set of doors.
 *
 * Sections come back in reading order with absolute `to` hrefs, already
 * permission-filtered and with any module that appeared higher up removed:
 * «اكشفلي» is one tile, not three.
 */
export function menuSections({
  can,
  user,
  isBoy,
  classes = [],
  myClassId,
  role,
  hasFeature,
}) {
  const seen = new Set()
  const fresh = (items) =>
    items.filter((item) => item && !seen.has(item.to) && (seen.add(item.to) || true))

  const sections = []

  // A boy's whole app is his own file: home, confession request and his profile.
  if (isBoy) {
    return [
      {
        label: 'حسابي',
        items: [
          { to: '/', icon: 'home', label: 'الرئيسية' },
          { to: '/visits', icon: 'calendar', label: 'طلب اعتراف' },
          { to: '/profile', icon: 'user', label: 'بياناتي وحسابي' },
        ],
      },
    ]
  }

  // One «الوحدات» group, never two. A multi-class login gets the global routes
  // and picks the class inside the page; a single-class login gets his own
  // class. Titling that group after the class only repeated the title he is
  // already looking at and duplicated every module under it.
  const mods =
    classes.length > 1
      ? globalModules({ can, user, hasFeature })
      : myClassId
        ? classModules({ can, user, hasFeature }).map((m) => ({
            ...m,
            to: classHref(myClassId, m.path),
          }))
        : []

  if (mods.length) sections.push({ label: 'الوحدات', items: fresh(mods) })

  const analytics = fresh(analyticsModules({ can, user, hasFeature }))
  if (analytics.length) sections.push({ label: 'تحليل', items: analytics })

  // The home tab already is `/`, and the modules group above covers its links.
  const fixed = fresh(
    rootLinks({ user, isBoy, can, role, hasFeature }).filter((l) => l.to !== '/'),
  )
  if (fixed.length) sections.push({ label: 'أقسام ثابتة', items: fixed })

  return sections.filter((s) => s.items.length)
}

export const classHref = (classId, path) =>
  `/class/${classId}${path ? `/${path}` : ''}`

/** `/class/12/boys` -> `"12"`; any other route -> `null`. */
export function classIdFrom(pathname) {
  const match = pathname.match(/^\/class\/(\d+)/)
  return match ? match[1] : null
}

/**
 * `NavLink` className callback. React Router only ever appends `active`, so
 * the styles here (`is-active`) have to be applied by hand.
 */
export const navClass = (base = 'nav-link') => ({ isActive }) =>
  isActive ? `${base} is-active` : base
