import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { format } from 'date-fns'
import { AlertCircle, BookOpenCheck, CalendarDays, ClipboardCheck, GraduationCap, IndianRupee, LoaderCircle, RefreshCw, Users } from 'lucide-react'
import { z } from 'zod'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { isSupabaseConfigured, supabase } from '../../../lib/supabase'
import { useAuth } from '../../../app/providers/auth-context'

const summarySchema = z.object({
  students_total: z.number().nullable(),
  students_active: z.number().nullable(),
  staff_total: z.number().nullable(),
  classes_total: z.number().nullable(),
  attendance_today: z.number().nullable(),
  present_today: z.number().nullable(),
  absent_today: z.number().nullable(),
  late_today: z.number().nullable(),
  fee_collection_today: z.number().nullable(),
  fees_outstanding: z.number().nullable(),
  pending_admissions: z.number().nullable(),
  upcoming_examinations: z.number().nullable(),
  attendance_trend: z.array(z.object({
    date: z.string(),
    present: z.number(),
    absent: z.number(),
  })),
  class_distribution: z.array(z.object({
    class: z.string(),
    students: z.number(),
  })),
})

const currency = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})

function formatChartDate(value: unknown, pattern: string) {
  const text = String(value)
  const datePart = text.match(/^\d{4}-\d{2}-\d{2}/)?.[0]
  if (!datePart) return text

  const date = new Date(`${datePart}T00:00:00`)
  return Number.isNaN(date.getTime()) ? text : format(date, pattern)
}

export function DashboardPage() {
  const { fullName, permissions, roles } = useAuth()
  const [todayLabel] = useState(() => format(new Date(), 'EEEE, d MMMM yyyy'))
  const canSeeFinance = roles.includes('Super Admin') || permissions.includes('fees.collect')
  const summaryQuery = useQuery({
    queryKey: ['admin-dashboard-summary'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.rpc('admin_dashboard_summary')
      if (error) throw error
      const parsed = summarySchema.safeParse(data)
      if (!parsed.success) throw new Error('Dashboard summary returned an unexpected response')
      return parsed.data
    },
  })

  const summary = summaryQuery.data
  const missingDashboardRpc = summaryQuery.error?.message.includes('admin_dashboard_summary') ?? false
  const metricCards = [
    { label: 'Total students', value: summary?.students_total, icon: GraduationCap, color: 'bg-indigo-50 text-indigo-700', formatValue: (value: number) => value.toLocaleString('en-IN') },
    { label: 'Active students', value: summary?.students_active, icon: GraduationCap, color: 'bg-blue-50 text-blue-700', formatValue: (value: number) => value.toLocaleString('en-IN') },
    { label: 'Teaching & staff', value: summary?.staff_total, icon: Users, color: 'bg-violet-50 text-violet-700', formatValue: (value: number) => value.toLocaleString('en-IN') },
    { label: 'Classes', value: summary?.classes_total, icon: BookOpenCheck, color: 'bg-sky-50 text-sky-700', formatValue: (value: number) => value.toLocaleString('en-IN') },
    { label: 'Attendance today', value: summary?.attendance_today, icon: ClipboardCheck, color: 'bg-cyan-50 text-cyan-700', formatValue: (value: number) => value.toLocaleString('en-IN') },
    { label: 'Present today', value: summary?.present_today, icon: ClipboardCheck, color: 'bg-teal-50 text-teal-700', formatValue: (value: number) => value.toLocaleString('en-IN') },
    { label: 'Absent today', value: summary?.absent_today, icon: CalendarDays, color: 'bg-rose-50 text-rose-700', formatValue: (value: number) => value.toLocaleString('en-IN') },
    { label: 'Late today', value: summary?.late_today, icon: CalendarDays, color: 'bg-orange-50 text-orange-700', formatValue: (value: number) => value.toLocaleString('en-IN') },
    { label: 'Fee collection today', value: canSeeFinance ? summary?.fee_collection_today : null, icon: IndianRupee, color: 'bg-amber-50 text-amber-700', formatValue: (value: number) => currency.format(value) },
    { label: 'Outstanding fees', value: canSeeFinance ? summary?.fees_outstanding : null, icon: IndianRupee, color: 'bg-orange-50 text-orange-700', formatValue: (value: number) => currency.format(value) },
    { label: 'Pending admissions', value: summary?.pending_admissions, icon: Users, color: 'bg-cyan-50 text-cyan-700', formatValue: (value: number) => value.toLocaleString('en-IN') },
    { label: 'Upcoming examinations', value: summary?.upcoming_examinations, icon: CalendarDays, color: 'bg-indigo-50 text-indigo-700', formatValue: (value: number) => value.toLocaleString('en-IN') },
  ]

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">{todayLabel}</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-950">Welcome, {fullName ?? 'Administrator'}</h1>
        </div>
        <button
          onClick={() => void summaryQuery.refetch()}
          disabled={summaryQuery.isFetching || !isSupabaseConfigured}
          className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 disabled:opacity-50"
        >
          <RefreshCw size={16} className={summaryQuery.isFetching ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      {!isSupabaseConfigured && (
        <div className="mt-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertCircle className="mt-0.5 shrink-0" size={18} />
          <div><p className="font-semibold">Database not connected</p><p className="mt-1">Configure Supabase and apply the migrations to load live school data.</p></div>
        </div>
      )}

      {summaryQuery.isError && (
        <div role="alert" className="mt-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <AlertCircle className="mt-0.5 shrink-0" size={18} />
          <div>
            <p className="font-semibold">Unable to load dashboard data</p>
            <p className="mt-1">{summaryQuery.error.message}</p>
            {missingDashboardRpc
              ? <p className="mt-1 text-red-800">Apply migration <code>202611300005_roles_and_authorization.sql</code> in Supabase. If it is already applied, reload the PostgREST schema cache.</p>
              : <p className="mt-1 text-red-800">Check your role permissions and the Supabase database configuration.</p>}
          </div>
        </div>
      )}

      <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-6">
        {metricCards.map(({ label, value, icon: Icon, color, formatValue }) => (
          <article key={label} className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-start justify-between">
              <div><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-2xl font-bold">{summaryQuery.isLoading ? '…' : value == null ? '—' : formatValue(value)}</p></div>
              <span className={`grid h-10 w-10 place-items-center rounded-lg ${color}`}><Icon size={20} /></span>
            </div>
          </article>
        ))}
      </section>

      <section className="mt-5 grid gap-5 xl:grid-cols-[1.4fr_.6fr]">
        <article className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold">Attendance · last 7 days</h2>
          {summaryQuery.isLoading ? <ChartLoading /> : summary?.attendance_trend.length ? (
            <div className="mt-5 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.attendance_trend} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={(value: string) => formatChartDate(value, 'dd MMM')} />
                  <YAxis allowDecimals={false} />
                  <Tooltip labelFormatter={(value) => formatChartDate(value, 'd MMM yyyy')} />
                  <Bar dataKey="present" name="Present" fill="#0d9488" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="absent" name="Absent" fill="#f97316" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <div className="mt-5 grid h-64 place-items-center rounded-lg border border-dashed border-slate-200 text-sm text-slate-400">Attendance data is unavailable for your role or has not been recorded.</div>}
        </article>
        <article className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold">Class distribution</h2>
          {summaryQuery.isLoading ? <ChartLoading /> : summary?.class_distribution.length ? (
            <div className="mt-5 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.class_distribution} layout="vertical" margin={{ top: 4, right: 12, left: 8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} />
                  <YAxis type="category" dataKey="class" width={76} />
                  <Tooltip />
                  <Bar dataKey="students" name="Students" fill="#2563eb" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <div className="mt-5 grid h-64 place-items-center rounded-lg border border-dashed border-slate-200 text-sm text-slate-400">No class data available.</div>}
        </article>
      </section>

      {summaryQuery.isFetching && !summaryQuery.isLoading && <p className="mt-4 flex items-center gap-2 text-xs text-slate-500"><LoaderCircle size={13} className="animate-spin" />Updating metrics</p>}
    </div>
  )
}

function ChartLoading() {
  return <div className="mt-5 grid h-64 place-items-center text-sm text-slate-400"><span className="flex items-center gap-2"><LoaderCircle size={16} className="animate-spin" />Loading report</span></div>
}
