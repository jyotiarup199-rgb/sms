import { Navigate, Outlet, Link } from 'react-router-dom'
import { AlertTriangle, LoaderCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import { useAuth } from '../providers/auth-context'
import { toast } from 'sonner'

type ProtectedRouteProps = {
  allowedRoles?: string[]
  allowedPermissions?: string[]
  children?: ReactNode
}

export function ProtectedRoute({ allowedRoles, allowedPermissions, children }: ProtectedRouteProps) {
  const { user, loading, roles, permissions, active, authorizationError, signOut } = useAuth()
  async function handleSignOut() {
    try {
      await signOut()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to sign out')
    }
  }
  if (loading) {
    return <div className="grid min-h-screen place-items-center"><LoaderCircle className="animate-spin text-[#123b68]" /></div>
  }
  if (!user) return <Navigate to="/login" replace />
  if (authorizationError) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 p-5">
        <section className="max-w-lg rounded-xl border border-red-200 bg-white p-7 text-center shadow-sm">
          <AlertTriangle className="mx-auto text-red-600" />
          <h1 className="mt-3 text-lg font-bold">Unable to verify your account</h1>
          <p className="mt-2 text-sm text-slate-600">{authorizationError}</p>
          <p className="mt-2 text-sm text-slate-500">Confirm that the database migrations have been applied and that your account has an assigned role.</p>
          <button onClick={handleSignOut} className="mt-5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white">Sign out</button>
        </section>
      </main>
    )
  }
  if (!active) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 p-5">
        <section className="max-w-lg rounded-xl border border-amber-200 bg-white p-7 text-center shadow-sm">
          <h1 className="text-lg font-bold">Account inactive</h1>
          <p className="mt-2 text-sm text-slate-600">Your account is inactive or its profile has not been provisioned. Contact your school administrator.</p>
          <button onClick={handleSignOut} className="mt-5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white">Sign out</button>
        </section>
      </main>
    )
  }
  if (allowedRoles && !roles.includes('Super Admin') && !roles.some((role) => allowedRoles.includes(role))) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 p-5">
        <section className="max-w-lg rounded-xl border border-slate-200 bg-white p-7 text-center shadow-sm">
          <h1 className="text-lg font-bold">This portal is not assigned to your account</h1>
          <p className="mt-2 text-sm text-slate-600">Your assigned roles: {roles.length ? roles.join(', ') : 'none'}.</p>
          <Link to="/" className="mt-5 inline-block rounded-lg bg-[#123b68] px-4 py-2 text-sm font-medium text-white">Return to public site</Link>
        </section>
      </main>
    )
  }
  if (allowedPermissions && !roles.includes('Super Admin') && !allowedPermissions.some((permission) => permissions.includes(permission))) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 p-5">
        <section className="max-w-lg rounded-xl border border-slate-200 bg-white p-7 text-center shadow-sm">
          <h1 className="text-lg font-bold">You don’t have permission to view this page</h1>
          <p className="mt-2 text-sm text-slate-600">Ask a school administrator to review your role permissions.</p>
          <Link to="/" className="mt-5 inline-block rounded-lg bg-[#123b68] px-4 py-2 text-sm font-medium text-white">Return to public site</Link>
        </section>
      </main>
    )
  }
  return children ? <>{children}</> : <Outlet />
}
