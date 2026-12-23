import { Navigate, Outlet, useLocation, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { featureFor } from '../lib/features'
import { Loading } from './ui/States'

/**
 * RequireAuth — blocks everything until the session is restored, then either
 * renders the routes below it or bounces to the activation screen (remembering
 * where we were headed). Used as a layout route, so it falls back to `<Outlet />`.
 *
 * The default landing screen is /signup ("تفعيل الحساب") — people arriving from
 * the link activate their account first, and reach the sign-in form from the
 * switcher at the top.
 *
 *   <Route element={<RequireAuth />}> ...protected routes... </Route>
 */
export function RequireAuth({ children }) {
  const { ready, isAuthenticated } = useAuth()
  const location = useLocation()

  if (!ready) {
    return (
      <div style={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }}>
        <Loading label="جارٍ تحميل الجلسة..." />
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/signup" replace state={{ from: location.pathname + location.search }} />
  }

  return children ?? <Outlet />
}

/**
 * RoleGuard — declarative per-route permission.
 *
 *   <Route element={<RoleGuard allow={(can, u) => can.seeDashboards(u)} />}>
 *
 * A denied user is sent home instead of a dead 403 page (the API would 403/404
 * anyway — the old UI just showed them the error).
 */
export function RoleGuard({ allow, children }) {
  const { user, can } = useAuth()
  if (!allow(can, user)) return <Navigate to="/" replace />
  return children ?? <Outlet />
}

/**
 * RequireClass — the URL names a class this login may not open (a boy typing
 * another class id, a servant promoted away, ...). Wait for the catalogue,
 * then bounce home exactly like the old router did.
 */
/**
 * FeatureGuard — a route the church's SaaS plan did not buy is treated like a
 * route that does not exist: the login goes home, exactly as it does for a
 * permission it does not hold.
 *
 *   <Route element={<FeatureGuard feature="inventory" />}> ... </Route>
 */
export function FeatureGuard({ feature, children }) {
  const { hasFeature } = useAuth()
  if (!hasFeature(feature)) return <Navigate to="/" replace />
  return children ?? <Outlet />
}

/**
 * FeatureOutlet — one guard for the whole tree: the current path decides which
 * plan feature it belongs to, and a missing feature sends the login home.
 * Wrapped around the shell's outlet so a route and its menu entry can never
 * disagree.
 */
export function FeatureOutlet() {
  const { hasFeature } = useAuth()
  const { pathname } = useLocation()
  const feature = featureFor(pathname)
  if (feature && !hasFeature(feature)) return <Navigate to="/" replace />
  return <Outlet />
}

export function RequireClass({ children }) {
  const { classReady, canAccess, accessibleClassIds } = useAuth()
  const { classId } = useParams()

  if (!classReady) {
    return (
      <div style={{ display: 'grid', placeItems: 'center', minHeight: '40vh' }}>
        <Loading label="جارٍ تحميل الفصل..." />
      </div>
    )
  }
  const inScope =
    accessibleClassIds == null ||
    accessibleClassIds.map(String).includes(String(classId))
  if (!inScope || !canAccess(classId)) return <Navigate to="/" replace />
  return children ?? <Outlet />
}

/**
 * RequireAssignment — some screens only make sense once the user has picked
 * the assignment (role + class) he is acting as. Bounce to the class picker
 * until one is selected.
 */
function NoAssignment() {
  const { logout } = useAuth()
  return (
    <div className="state-block" style={{ margin: '10vh auto', maxWidth: 440 }}>
      <div className="state-block__title">حسابك مش مربوط بتكليف</div>
      <div className="state-block__msg">
        لسه مفيش دور أو فصل متسجل لحسابك. كلّم أمين الفصل يضيفك، وبعدها سجّل الدخول
        تاني.
      </div>
      <button type="button" className="btn btn-primary" onClick={logout}>
        تسجيل الخروج
      </button>
    </div>
  )
}

export function RequireAssignment({ children }) {
  const { activeAssignment, assignments, isAuthenticated, isSuperAdmin } = useAuth()
  if (!isAuthenticated) return <Navigate to="/signup" replace />
  // A platform owner has no class assignment; every other login is expected
  // to hold at least one active assignment. Sending him to "/" would land on
  // this same guard and loop forever, so explain the state instead.
  if (assignments.length === 0 && !isSuperAdmin) return <NoAssignment />
  if (assignments.length > 0 && !activeAssignment) {
    return (
      <div style={{ display: 'grid', placeItems: 'center', minHeight: '40vh' }}>
        <Loading label="جارٍ اختيار المهمة النشطة..." />
      </div>
    )
  }
  return children ?? <Outlet />
}
