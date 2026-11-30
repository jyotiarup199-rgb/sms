import { Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from './AppLayout'
import { lazy, Suspense } from 'react'

const PortalDashboard = lazy(() => import('../../features/dashboard/pages/PortalDashboard').then((module) => ({ default: module.PortalDashboard })))
const NotificationsPage = lazy(() => import('../../features/notifications/pages/NotificationsPage').then((module) => ({ default: module.NotificationsPage })))
const FamilyFeesPage = lazy(() => import('../../features/fees/pages/FamilyFeesPage').then((module) => ({ default: module.FamilyFeesPage })))

export function PortalLayout({ portal }: { portal: string }) {
  const path = portal.toLowerCase()
  return (
    <Routes>
      <Route element={<AppLayout portal={`${portal} Portal`} />}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading portal…</div>}><PortalDashboard portal={`${portal} Portal`} /></Suspense>} />
        {(portal === 'Parent' || portal === 'Student') && <Route path="fees" element={<Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading family fees…</div>}><FamilyFeesPage /></Suspense>} />}
        <Route path="notifications" element={<Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading notifications…</div>}><NotificationsPage /></Suspense>} />
        <Route path="*" element={<Navigate to={`/${path}/dashboard`} replace />} />
      </Route>
    </Routes>
  )
}
