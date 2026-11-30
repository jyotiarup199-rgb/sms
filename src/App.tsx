import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { PublicLayout } from './app/layouts/PublicLayout'
import { AppLayout } from './app/layouts/AppLayout'
import { HomePage } from './features/website/pages/HomePage'
import { AuthProvider } from './app/providers/AuthProvider'
import { ProtectedRoute } from './app/guards/ProtectedRoute'
import { PortalLayout } from './app/layouts/PortalLayout'

const DashboardPage = lazy(() => import('./features/dashboard/pages/DashboardPage').then((module) => ({ default: module.DashboardPage })))
const StudentsPage = lazy(() => import('./features/students/pages/StudentsPage').then((module) => ({ default: module.StudentsPage })))
const AdmissionsPage = lazy(() => import('./features/admissions/pages/AdmissionsPage').then((module) => ({ default: module.AdmissionsPage })))
const AcademicsPage = lazy(() => import('./features/academics/pages/AcademicsPage').then((module) => ({ default: module.AcademicsPage })))
const TimetablePage = lazy(() => import('./features/academics/pages/TimetablePage').then((module) => ({ default: module.TimetablePage })))
const AttendancePage = lazy(() => import('./features/attendance/pages/AttendancePage').then((module) => ({ default: module.AttendancePage })))
const ExaminationsPage = lazy(() => import('./features/examinations/pages/ExaminationsPage').then((module) => ({ default: module.ExaminationsPage })))
const FeesPage = lazy(() => import('./features/fees/pages/FeesPage').then((module) => ({ default: module.FeesPage })))
const StaffPage = lazy(() => import('./features/staff/pages/StaffPage').then((module) => ({ default: module.StaffPage })))
const LibraryPage = lazy(() => import('./features/library/pages/LibraryPage').then((module) => ({ default: module.LibraryPage })))
const TransportPage = lazy(() => import('./features/transport/pages/TransportPage').then((module) => ({ default: module.TransportPage })))
const LearningPage = lazy(() => import('./features/academics/pages/LearningPage').then((module) => ({ default: module.LearningPage })))
const PayrollPage = lazy(() => import('./features/staff/pages/PayrollPage').then((module) => ({ default: module.PayrollPage })))
const ReportsPage = lazy(() => import('./features/reports/pages/ReportsPage').then((module) => ({ default: module.ReportsPage })))
const NotificationsPage = lazy(() => import('./features/notifications/pages/NotificationsPage').then((module) => ({ default: module.NotificationsPage })))
const AccountingPage = lazy(() => import('./features/accounting/pages/AccountingPage').then((module) => ({ default: module.AccountingPage })))
const SettingsPage = lazy(() => import('./features/settings/pages/SettingsPage').then((module) => ({ default: module.SettingsPage })))
const LoginPage = lazy(() => import('./features/authentication/pages/LoginPage').then((module) => ({ default: module.LoginPage })))
const ForgotPasswordPage = lazy(() => import('./features/authentication/pages/ForgotPasswordPage').then((module) => ({ default: module.ForgotPasswordPage })))

const ADMIN_ROLES = [
  'Super Admin', 'Principal', 'Vice Principal', 'Academic Admin',
  'Admission Officer', 'Accountant', 'HR Manager', 'Librarian',
  'Transport Manager', 'Receptionist',
]

const PORTALS = [
  { path: 'student', portal: 'Student', roles: ['Student'] },
  { path: 'parent', portal: 'Parent', roles: ['Parent'] },
  { path: 'teacher', portal: 'Teacher', roles: ['Teacher', 'Class Teacher'] },
  { path: 'principal', portal: 'Principal', roles: ['Principal', 'Vice Principal'] },
  { path: 'accountant', portal: 'Accountant', roles: ['Accountant'] },
  { path: 'librarian', portal: 'Librarian', roles: ['Librarian'] },
  { path: 'staff', portal: 'Staff', roles: ['Staff', 'HR Manager'] },
]

export default function App() {
  return (
    <AuthProvider>
      <Suspense fallback={<div className="grid min-h-screen place-items-center text-sm text-slate-500">Loading school portal…</div>}>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route index element={<HomePage />} />
            <Route path="login" element={<LoginPage />} />
            <Route path="forgot-password" element={<ForgotPasswordPage />} />
          </Route>

          <Route element={<ProtectedRoute />}>
            <Route element={<ProtectedRoute allowedRoles={ADMIN_ROLES} />}>
              <Route element={<AppLayout />}>
                <Route path="admin" element={<Navigate to="/admin/dashboard" replace />} />
                <Route path="admin/dashboard" element={<ProtectedRoute allowedPermissions={['reports.view', 'students.view']}><DashboardPage /></ProtectedRoute>} />
                <Route path="admin/students" element={<ProtectedRoute allowedPermissions={['students.view']}><StudentsPage /></ProtectedRoute>} />
                <Route path="admin/admissions" element={<ProtectedRoute allowedPermissions={['admissions.manage']}><AdmissionsPage /></ProtectedRoute>} />
                <Route path="admin/academics" element={<ProtectedRoute allowedPermissions={['academics.manage']}><AcademicsPage /></ProtectedRoute>} />
                <Route path="admin/learning" element={<ProtectedRoute allowedPermissions={['curriculum.manage', 'assignments.manage', 'academics.manage']}><LearningPage /></ProtectedRoute>} />
                <Route path="admin/timetable" element={<ProtectedRoute allowedPermissions={['timetable.manage']}><TimetablePage /></ProtectedRoute>} />
                <Route path="admin/attendance" element={<ProtectedRoute allowedPermissions={['attendance.view', 'attendance.mark']}><AttendancePage /></ProtectedRoute>} />
                <Route path="admin/examinations" element={<ProtectedRoute allowedPermissions={['examinations.manage']}><ExaminationsPage /></ProtectedRoute>} />
                <Route path="admin/fees" element={<ProtectedRoute allowedPermissions={['fees.collect']}><FeesPage /></ProtectedRoute>} />
                <Route path="admin/staff" element={<ProtectedRoute allowedPermissions={['staff.manage']}><StaffPage /></ProtectedRoute>} />
                <Route path="admin/payroll" element={<ProtectedRoute allowedPermissions={['payroll.manage']}><PayrollPage /></ProtectedRoute>} />
                <Route path="admin/accounting" element={<ProtectedRoute allowedPermissions={['accounting.manage']}><AccountingPage /></ProtectedRoute>} />
                <Route path="admin/library" element={<ProtectedRoute allowedPermissions={['library.manage']}><LibraryPage /></ProtectedRoute>} />
                <Route path="admin/transport" element={<ProtectedRoute allowedPermissions={['transport.manage']}><TransportPage /></ProtectedRoute>} />
                <Route path="admin/reports" element={<ProtectedRoute allowedPermissions={['reports.view', 'reports.export', 'accounting.manage']}><ReportsPage /></ProtectedRoute>} />
                <Route path="admin/notifications" element={<ProtectedRoute allowedPermissions={['notifications.view']}><NotificationsPage /></ProtectedRoute>} />
                <Route path="admin/settings" element={<ProtectedRoute allowedPermissions={['settings.manage']}><SettingsPage /></ProtectedRoute>} />
              </Route>
            </Route>

            {PORTALS.map(({ path, portal, roles }) => (
              <Route key={path} path={`${path}/*`} element={
                <ProtectedRoute allowedRoles={roles}>
                  <PortalLayout portal={portal} />
                </ProtectedRoute>
              } />
            ))}
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </AuthProvider>
  )
}
