import { Outlet, Link, useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Bell, LayoutDashboard, GraduationCap, ClipboardCheck,
  CalendarDays, BookOpenCheck, IndianRupee, Users, Library, Bus,
  Settings, Menu, Search, X, LogOut, BarChart3,
} from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../providers/auth-context'
import { toast } from 'sonner'
import { isSupabaseConfigured } from '../../lib/supabase-config'

const navigation: { label: string; to: string; icon: typeof LayoutDashboard; permission?: string; permissions?: string[] }[] = [
  { label: 'Dashboard', to: '/admin/dashboard', icon: LayoutDashboard, permissions: ['reports.view', 'students.view'] },
  { label: 'Students', to: '/admin/students', icon: GraduationCap, permission: 'students.view' },
  { label: 'Admissions', to: '/admin/admissions', icon: Users, permission: 'admissions.manage' },
  { label: 'Academics', to: '/admin/academics', icon: BookOpenCheck, permission: 'academics.manage' },
  { label: 'Curriculum & learning', to: '/admin/learning', icon: BookOpenCheck, permissions: ['curriculum.manage', 'assignments.manage', 'academics.manage'] },
  { label: 'Timetable', to: '/admin/timetable', icon: CalendarDays, permission: 'timetable.manage' },
  { label: 'Attendance', to: '/admin/attendance', icon: ClipboardCheck, permissions: ['attendance.view', 'attendance.mark'] },
  { label: 'Examinations', to: '/admin/examinations', icon: CalendarDays, permission: 'examinations.manage' },
  { label: 'Fee Management', to: '/admin/fees', icon: IndianRupee, permission: 'fees.collect' },
  { label: 'Staff', to: '/admin/staff', icon: Users, permission: 'staff.manage' },
  { label: 'Payroll & leave', to: '/admin/payroll', icon: IndianRupee, permission: 'payroll.manage' },
  { label: 'Accounting', to: '/admin/accounting', icon: IndianRupee, permission: 'accounting.manage' },
  { label: 'Library', to: '/admin/library', icon: Library, permission: 'library.manage' },
  { label: 'Transport', to: '/admin/transport', icon: Bus, permission: 'transport.manage' },
  { label: 'Reports', to: '/admin/reports', icon: BarChart3, permissions: ['reports.view', 'reports.export', 'accounting.manage'] },
  { label: 'Notifications', to: '/admin/notifications', icon: Bell, permission: 'notifications.view' },
  { label: 'Settings', to: '/admin/settings', icon: Settings, permission: 'settings.manage' },
]

export function AppLayout({ portal = 'Administration' }: { portal?: string }) {
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const { user, fullName, roles, permissions, signOut } = useAuth()
  const schoolNameQuery = useQuery({
    queryKey: ['school-settings-brand'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      const { supabase } = await import('../../lib/supabase')
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('school_settings').select('school_name').eq('id', 1).maybeSingle()
      if (error) throw error
      return data?.school_name ?? 'North Valley'
    },
  })
  const isSuperAdmin = roles.includes('Super Admin')
  const isAdmin = portal === 'Administration'
  const portalPath = `/${portal.toLowerCase().replace(/\s+portal$/, '').replace(/\s+/g, '-')}`
  const visibleNavigation = isAdmin
    ? navigation.filter(({ permission, permissions: anyOf }) => isSuperAdmin || (anyOf ?? (permission ? [permission] : [])).some((key) => permissions.includes(key)))
    : [
      { label: 'Dashboard', to: `${portalPath}/dashboard`, icon: LayoutDashboard, permission: '' },
      ...(['Parent Portal', 'Student Portal'].includes(portal)
        ? [{ label: 'Fee account', to: `${portalPath}/fees`, icon: IndianRupee, permission: '' }]
        : []),
    ]

  async function handleSignOut() {
    try {
      await signOut()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to sign out')
    }
  }

  return (
    <div className="min-h-screen bg-[#f4f7fb]">
      {open && <button aria-label="Close navigation" className="fixed inset-0 z-40 bg-slate-950/30 lg:hidden" onClick={() => setOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-[#102c46] text-white transition-transform lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex h-16 items-center justify-between px-5">
          <Link to={isAdmin ? '/admin/dashboard' : `${portalPath}/dashboard`} className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-white/10"><GraduationCap size={20} /></span>
            <div><p className="text-sm font-bold">{schoolNameQuery.data ?? 'North Valley'}</p><p className="text-[11px] text-slate-300">{portal}</p></div>
          </Link>
          <button className="lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><X size={20} /></button>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {visibleNavigation.map(({ label, to, icon: Icon }) => {
            const active = location.pathname === to
            return (
              <Link key={to} to={to} onClick={() => setOpen(false)} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm ${active ? 'bg-white text-[#102c46] shadow-sm' : 'text-slate-300 hover:bg-white/8 hover:text-white'}`}>
                <Icon size={18} /><span>{label}</span>
              </Link>
            )
          })}
        </nav>
        <div className="border-t border-white/10 p-4">
          <div className="flex items-center gap-3 rounded-lg bg-white/5 p-3">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-teal-500 text-sm font-bold">{(fullName ?? user?.email ?? 'U').slice(0, 2).toUpperCase()}</div>
            <div className="min-w-0"><p className="truncate text-sm font-semibold">{fullName ?? user?.email ?? 'User'}</p><p className="truncate text-xs text-slate-300">{roles.join(', ')}</p></div>
          </div>
        </div>
      </aside>
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 lg:px-7">
          <div className="flex items-center gap-3">
            <button className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={20} /></button>
            <div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-400 md:flex md:w-72">
              <Search size={16} /><span>Search students, staff...</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link to={isAdmin ? '/admin/notifications' : `${portalPath}/notifications`} className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Notifications"><Bell size={19} /></Link>
            <button onClick={handleSignOut} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100" aria-label="Sign out"><LogOut size={17} /><span className="hidden sm:inline">Sign out</span></button>
          </div>
        </header>
        <main className="p-4 lg:p-7"><Outlet /></main>
      </div>
    </div>
  )
}
