import { Navigate, Route, Routes, useParams, useSearchParams } from 'react-router-dom'
import { RequireAuth, RequireAssignment, RequireClass, RoleGuard } from '../components/Guards'
import { AppShell } from '../components/layout/AppShell'

import LoginPage from '../features/auth/LoginPage'
import SignUpPage from '../features/auth/SignUpPage'
import HomePage from '../features/home/HomePage'
import ClassesPage from '../features/classes/ClassesPage'
import MyTripPage from '../features/myTrip/MyTripPage'
import TripActionsPage from '../features/myTrip/TripActionsPage'
import ServantTripDetail from '../features/servantTrips/ServantTripDetail'
import TasksPage from '../features/tasks/TasksPage'
import TaskActionsPage from '../features/tasks/TaskActionsPage'
import ClassOverviewPage from '../features/classes/ClassOverviewPage'
import BoysPage from '../features/boys/BoysPage'
import AttendancePage from '../features/attendance/AttendancePage'
import TeachersPage from '../features/teachers/TeachersPage'
import TeacherCheckPage from '../features/checks/TeacherCheckPage'
import FollowUpPage from '../features/followup/FollowUpPage'
import GroupsPage from '../features/groups/GroupsPage'
import TeamsPage from '../features/teams/TeamsPage'
import RevealPage from '../features/reveal/RevealPage'
import ProfilePage from '../features/profile/ProfilePage'
import BoysDashboard from '../features/dashboard/BoysDashboard'
import TodayCheckPage from '../features/dashboard/boys/TodayCheckPage'
import FollowUpPerformancePage from '../features/followup/FollowUpPerformancePage'
import TeachersDashboard from '../features/dashboard/TeachersDashboard'
import BirthdaysPage from '../features/birthdays/BirthdaysPage'
import NotificationsPage from '../features/notifications/NotificationsPage'
import ChurchesPage from '../features/churches/ChurchesPage'
import VisitMapPage from '../features/locations/VisitMapPage'
import VisitsPage from '../features/visits/VisitsPage'
import InventoryPage from '../features/inventory/InventoryPage'
import LessonsPage from '../features/lessons/LessonsPage'
import ReferencesPage from '../features/references/ReferencesPage'
import PromotionsPage from '../features/promotions/PromotionsPage'
import TokensPage from '../features/tokens/TokensPage'
import PeoplePage from '../features/people/PeoplePage'
import PersonPage from '../features/people/PersonPage'
import SubscriptionPage from '../features/billing/SubscriptionPage'
import LandingPage from '../features/landing/LandingPage'
import NotFound from './NotFound'

/** The whole route tree, under the three guards every screen leans on. */
export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignUpPage />} />
      {/* The public SaaS page: its own layout, no shell, no login. */}
      <Route path="/site" element={<LandingPage />} />

      <Route element={<RequireAuth />}>
        <Route element={<RequireAssignment />}>
          <Route element={<AppShell />}>
          <Route index element={<HomePage />} />

          <Route
            path="groups"
            element={
              <RoleGuard allow={(c, u) => c.seeGroups(u)}>
                <GroupsPage />
              </RoleGuard>
            }
          />

          <Route
            path="teams"
            element={
              <RoleGuard allow={(c, u) => c.seeTeams(u)}>
                <TeamsPage />
              </RoleGuard>
            }
          />

          <Route
            path="reveal"
            element={
              <RoleGuard allow={(c, u) => c.seeReveal(u)}>
                <RevealPage />
              </RoleGuard>
            }
          />

          <Route path="dashboard" element={<Navigate to="/dashboard/boys" replace />} />
          <Route
            path="dashboard/boys"
            element={
              <RoleGuard allow={(c, u) => c.seeBoysDashboard(u)}>
                <BoysDashboard />
              </RoleGuard>
            }
          />
          <Route
            path="dashboard/boys/today-check"
            element={
              <RoleGuard allow={(c, u) => c.seeBoysDashboard(u)}>
                <TodayCheckPage />
              </RoleGuard>
            }
          />
          <Route
            path="dashboard/follow-up"
            element={
              <RoleGuard allow={(c, u) => c.seeFollowUpPerformance(u)}>
                <FollowUpPerformancePage />
              </RoleGuard>
            }
          />
          <Route
            path="dashboard/teachers"
            element={
              <RoleGuard allow={(c, u) => c.seeTeachersDashboard(u)}>
                <TeachersDashboard />
              </RoleGuard>
            }
          />

          <Route
            path="visits"
            element={
              <RoleGuard allow={(c, u) => c.bookVisit(u)}>
                <VisitsPage />
              </RoleGuard>
            }
          />

          <Route
            path="inventory"
            element={
              <RoleGuard allow={(c, u) => c.seeInventory(u)}>
                <InventoryPage />
              </RoleGuard>
            }
          />

          <Route
            path="lessons"
            element={
              <RoleGuard allow={(c, u) => c.seeMyMissions(u)}>
                <LessonsPage />
              </RoleGuard>
            }
          />

          <Route
            path="promotions"
            element={
              <RoleGuard allow={(c, u) => c.runPromotions(u)}>
                <PromotionsPage />
              </RoleGuard>
            }
          />

          <Route
            path="tokens"
            element={
              <RoleGuard allow={(c, u) => c.seeTokens(u)}>
                <TokensPage />
              </RoleGuard>
            }
          />

          <Route
            path="references"
            element={
              <RoleGuard allow={(c, u) => c.seeReferences(u)}>
                <ReferencesPage />
              </RoleGuard>
            }
          />

          <Route
            path="birthdays"
            element={
              <RoleGuard allow={(c, u) => c.seeBirthdays(u)}>
                <BirthdaysPage />
              </RoleGuard>
            }
          />

          <Route path="class/:classId" element={<ClassRoute><ClassOverviewPage /></ClassRoute>} />
          <Route path="class/:classId/boys" element={<ClassRoute><BoysPage /></ClassRoute>} />
          <Route path="class/:classId/attendance" element={<ClassRoute><AttendancePage /></ClassRoute>} />
          <Route path="class/:classId/followup" element={<ClassRoute><FollowUpPage /></ClassRoute>} />
          <Route
            path="class/:classId/visit-map"
            element={
              <ClassRoute>
                <RoleGuard allow={(c, u) => c.writeFollowUp(u)}>
                  <VisitMapPage />
                </RoleGuard>
              </ClassRoute>
            }
          />

          <Route
            path="class/:classId/teachers"
            element={
              <ClassRoute>
                <RoleGuard allow={(c, u) => c.seeServants(u)}>
                  <TeachersPage />
                </RoleGuard>
              </ClassRoute>
            }
          />

          <Route
            path="class/:classId/checks"
            element={
              <ClassRoute>
                <RoleGuard allow={(c, u) => c.seeChecks(u)}>
                  <TeacherCheckPage />
                </RoleGuard>
              </ClassRoute>
            }
          />

          {/* Global modules — the super admin sees every class at once and
              scopes each page with its own in-page class filter. */}
          <Route
            path="classes"
            element={
              <RoleGuard allow={(c, u) => c.manageClasses(u)}>
                <ClassesPage />
              </RoleGuard>
            }
          />
          <Route path="trips" element={<Navigate to="/myTrip" replace />} />
          <Route
            path="myTrip"
            element={
              <RoleGuard allow={(c, u) => c.seeTrips(u)}>
                <MyTripPage />
              </RoleGuard>
            }
          />
          <Route
            path="myTrip/:tripId"
            element={
              <RoleGuard allow={(c, u) => c.seeTrips(u)}>
                <TripDetail />
              </RoleGuard>
            }
          />
          {/* Servant trips are a tab of رحلتي now; old links keep working. */}
          <Route path="servant-trips" element={<ServantTripRedirect />} />
          <Route path="servant-trips/:tripId" element={<ServantTripRedirect />} />
          <Route
            path="tasks"
            element={
              <RoleGuard allow={(c, u) => c.seeTasks(u)}>
                <TasksPage />
              </RoleGuard>
            }
          />
          <Route
            path="tasks/:taskId"
            element={
              <RoleGuard allow={(c, u) => c.seeTasks(u)}>
                <TaskActionsPage />
              </RoleGuard>
            }
          />
          <Route
            path="boys"
            element={
              <RoleGuard allow={(c, u) => c.editBoys(u)}>
                <BoysPage />
              </RoleGuard>
            }
          />
          <Route
            path="attendance"
            element={
              <RoleGuard allow={(c, u) => c.writeAttendance(u)}>
                <AttendancePage />
              </RoleGuard>
            }
          />
          <Route
            path="followup"
            element={
              <RoleGuard allow={(c, u) => c.writeFollowUp(u)}>
                <FollowUpPage />
              </RoleGuard>
            }
          />
          <Route
            path="teachers"
            element={
              <RoleGuard allow={(c, u) => c.seeServants(u)}>
                <TeachersPage />
              </RoleGuard>
            }
          />
          <Route
            path="checks"
            element={
              <RoleGuard allow={(c, u) => c.seeChecks(u)}>
                <TeacherCheckPage />
              </RoleGuard>
            }
          />

          <Route
            path="notifications"
            element={
              <RoleGuard allow={(c, u) => c.sendNotifications(u)}>
                <NotificationsPage />
              </RoleGuard>
            }
          />
          <Route
            path="churches"
            element={
              <RoleGuard allow={(_, u) => u?.role === 'super_admin'}>
                <ChurchesPage />
              </RoleGuard>
            }
          />
          <Route
            path="subscription"
            element={
              <RoleGuard allow={(c, u) => c.writeDirectory(u)}>
                <SubscriptionPage />
              </RoleGuard>
            }
          />
          <Route
            path="visit-map"
            element={
              <RoleGuard allow={(c, u) => c.writeFollowUp(u)}>
                <VisitMapPage />
              </RoleGuard>
            }
          />

          {/* One directory keyed on the human; his roles are assignments. */}
          <Route
            path="people"
            element={
              <RoleGuard allow={(c, u) => c.seeServants(u)}>
                <PeoplePage />
              </RoleGuard>
            }
          />
          <Route
            path="people/new"
            element={
              <RoleGuard allow={(c, u) => c.writeBoys(u)}>
                <PersonPage />
              </RoleGuard>
            }
          />
          <Route
            path="people/:personId"
            element={
              <RoleGuard allow={(c, u) => c.seeServants(u)}>
                <PersonPage />
              </RoleGuard>
            }
          />

          <Route path="profile" element={<ProfilePage />} />

          <Route path="*" element={<NotFound />} />
        </Route>
        </Route>
      </Route>
    </Routes>
  )
}

/** Applies the class-access rule to everything under /class/:classId. */
function ClassRoute({ children }) {
  return <RequireClass>{children}</RequireClass>
}

/** `/myTrip/:tripId` opens a boy trip or, with `?kind=servants`, a servant one. */
function TripDetail() {
  const [params] = useSearchParams()
  return params.get('kind') === 'servants' ? <ServantTripDetail /> : <TripActionsPage />
}

/** `/servant-trips…` used to be its own module; it is a tab of رحلتي. */
function ServantTripRedirect() {
  const { tripId } = useParams()
  const to = tripId ? `/myTrip/${tripId}?kind=servants` : '/myTrip?kind=servants'
  return <Navigate to={to} replace />
}
