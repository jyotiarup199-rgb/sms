import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarCheck, Plus, Search, X } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { isSupabaseConfigured, supabase } from '../../../lib/supabase'
import { useAuth } from '../../../app/providers/auth-context'

const staffSchema = z.object({
  employee_id: z.string().trim().min(1, 'Employee ID is required').max(50),
  first_name: z.string().trim().min(1, 'First name is required').max(100),
  last_name: z.string().trim().max(100),
  email: z.union([z.literal(''), z.email('Enter a valid email address')]),
  phone: z.string().trim().max(30),
  designation: z.string().trim().max(100),
  department: z.string().trim().max(100),
  qualification: z.string().trim().max(150),
  experience_years: z.preprocess((value) => value === '' || value === undefined ? undefined : value, z.coerce.number().int().min(0).optional()),
  joining_date: z.union([z.literal(''), z.iso.date()]),
})
type StaffForm = z.infer<typeof staffSchema>
type Employee = {
  id: string
  employee_id: string
  first_name: string
  last_name: string | null
  email: string | null
  phone: string | null
  designation: string | null
  department: string | null
  qualification: string | null
  experience_years: number | null
  joining_date: string | null
  employment_status: string
  created_at: string
}
type EmployeeAttendance = { employee_id: string; status: 'present' | 'absent' | 'late' | 'half_day' | 'leave'; check_in: string | null; check_out: string | null; remarks: string | null }

export function StaffPage() {
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [attendanceDate, setAttendanceDate] = useState(() => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()))
  const [attendanceDraft, setAttendanceDraft] = useState<Record<string, EmployeeAttendance['status']>>({})
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const { register, handleSubmit, reset, formState: { errors } } = useForm<z.input<typeof staffSchema>, unknown, StaffForm>({
    resolver: zodResolver(staffSchema),
    defaultValues: { employee_id: '', first_name: '', last_name: '', email: '', phone: '', designation: '', department: '', qualification: '', experience_years: undefined, joining_date: '' },
  })

  const employeesQuery = useQuery({
    queryKey: ['employees', search],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      let request = supabase.from('employees')
        .select('id,employee_id,first_name,last_name,email,phone,designation,department,qualification,experience_years,joining_date,employment_status,created_at')
        .order('first_name').limit(200)
      const filter = search.trim().replace(/[%_,().]/g, '')
      if (filter) request = request.or(`employee_id.ilike.%${filter}%,first_name.ilike.%${filter}%,last_name.ilike.%${filter}%,email.ilike.%${filter}%`)
      const { data, error } = await request
      if (error) throw error
      return data as Employee[]
    },
  })
  const attendanceEmployeesQuery = useQuery({
    queryKey: ['attendance-employees'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('employees')
        .select('id,employee_id,first_name,last_name,email,phone,designation,department,qualification,experience_years,joining_date,employment_status,created_at')
        .eq('employment_status', 'active').order('first_name').limit(500)
      if (error) throw error
      return data as Employee[]
    },
  })
  const attendanceQuery = useQuery({
    queryKey: ['employee-attendance', attendanceDate],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('employee_attendance')
        .select('employee_id,status,check_in,check_out,remarks')
        .eq('attendance_date', attendanceDate)
      if (error) throw error
      return data as EmployeeAttendance[]
    },
  })

  const createEmployee = useMutation({
    mutationFn: async (values: StaffForm) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.from('employees').insert({
        ...values,
        last_name: values.last_name || null,
        email: values.email || null,
        phone: values.phone || null,
        designation: values.designation || null,
        department: values.department || null,
        qualification: values.qualification || null,
        experience_years: values.experience_years ?? null,
        joining_date: values.joining_date || null,
      })

      if (error) throw error
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['employees'] })
      reset()
      setShowForm(false)
      toast.success('Employee record created')
    },
    onError: (error) => toast.error(error.message),
  })

  const changeStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.from('employees').update({ employment_status: status }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['employees'] }) },
    onError: (error) => toast.error(error.message),
  })

  const saveAttendance = useMutation({
    mutationFn: async () => {
      if (!supabase || !user) throw new Error('Your authenticated account is required')
      const employees = attendanceEmployeesQuery.data ?? []
      if (!employees.length) throw new Error('No active employees are available for this attendance list')
      const old = new Map((attendanceQuery.data ?? []).map((row) => [row.employee_id, row]))
      const rows = employees.map((employee) => ({
        employee_id: employee.id,
        attendance_date: attendanceDate,
        status: attendanceDraft[employee.id] ?? old.get(employee.id)?.status ?? 'present',
        check_in: old.get(employee.id)?.check_in ?? null,
        check_out: old.get(employee.id)?.check_out ?? null,
        remarks: old.get(employee.id)?.remarks ?? null,
        marked_by: user.id,
      }))
      const { error } = await supabase.from('employee_attendance').upsert(rows, { onConflict: 'employee_id,attendance_date' })
      if (error) throw error
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['employee-attendance', attendanceDate] })
      setAttendanceDraft({})
      toast.success('Staff attendance saved')
    },
    onError: (error) => toast.error(error.message),
  })

  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-bold">Staff</h1><p className="mt-1 text-sm text-slate-500">Employee records and employment status.</p></div><button disabled={!isSupabaseConfigured} onClick={() => setShowForm(true)} className="flex items-center gap-2 rounded-lg bg-[#123b68] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"><Plus size={17} /> Add employee</button></header>
      <div className="mt-6 rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center gap-2 border-b border-slate-200 p-4 text-slate-400"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, employee ID, email" className="w-full max-w-md text-sm text-slate-900 outline-none" /></div>
        {!isSupabaseConfigured ? <Empty text="Connect Supabase to manage employee records." /> : employeesQuery.isLoading ? <Loading /> : employeesQuery.isError ? <ErrorPanel message={employeesQuery.error.message} /> : !employeesQuery.data?.length ? <Empty text="No employee records found." /> : (
          <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-slate-500"><tr><th className="px-5 py-3">Employee</th><th className="px-5 py-3">Department / designation</th><th className="px-5 py-3">Contact</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Action</th></tr></thead><tbody>
            {employeesQuery.data.map((employee) => <tr key={employee.id} className="border-t border-slate-100"><td className="px-5 py-4"><p className="font-semibold">{employee.first_name} {employee.last_name}</p><p className="text-xs text-slate-500">{employee.employee_id}</p></td><td className="px-5 py-4">{employee.department || '—'}<p className="text-xs text-slate-500">{employee.designation || '—'}</p></td><td className="px-5 py-4">{employee.email || employee.phone || '—'}</td><td className="px-5 py-4"><span className={`rounded-full px-2 py-1 text-xs ${employee.employment_status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{employee.employment_status}</span></td><td className="px-5 py-4"><button onClick={() => changeStatus.mutate({ id: employee.id, status: employee.employment_status === 'active' ? 'inactive' : 'active' })} className="rounded border border-slate-200 px-2 py-1 text-xs">Set {employee.employment_status === 'active' ? 'inactive' : 'active'}</button></td></tr>)}
          </tbody></table></div>
        )}
      </div>
      {showForm && <div className="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-slate-950/40 p-4"><form onSubmit={handleSubmit((values) => createEmployee.mutate(values))} className="my-auto w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between"><div><h2 className="text-xl font-bold">Add employee</h2><p className="mt-1 text-sm text-slate-500">Add staff details. User login invitations are managed separately.</p></div><button type="button" onClick={() => { setShowForm(false); reset() }} aria-label="Close"><X size={20} /></button></div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field label="Employee ID" error={errors.employee_id?.message}><input {...register('employee_id')} className="form-input" /></Field>
          <Field label="First name" error={errors.first_name?.message}><input {...register('first_name')} className="form-input" /></Field>
          <Field label="Last name" error={errors.last_name?.message}><input {...register('last_name')} className="form-input" /></Field>
          <Field label="Email" error={errors.email?.message}><input {...register('email')} type="email" className="form-input" /></Field>
          <Field label="Phone" error={errors.phone?.message}><input {...register('phone')} type="tel" className="form-input" /></Field>
          <Field label="Department" error={errors.department?.message}><input {...register('department')} className="form-input" /></Field>
          <Field label="Designation" error={errors.designation?.message}><input {...register('designation')} className="form-input" /></Field>
          <Field label="Qualification" error={errors.qualification?.message}><input {...register('qualification')} className="form-input" /></Field>
          <Field label="Experience (years)" error={errors.experience_years?.message}><input {...register('experience_years')} type="number" min="0" className="form-input" /></Field>
          <Field label="Joining date" error={errors.joining_date?.message}><input {...register('joining_date')} type="date" className="form-input" /></Field>
        </div>
        <div className="mt-6 flex justify-end gap-3"><button type="button" onClick={() => { setShowForm(false); reset() }} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancel</button><button disabled={createEmployee.isPending} className="rounded-lg bg-[#123b68] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{createEmployee.isPending ? 'Saving…' : 'Save employee'}</button></div>
      </form></div>}
      <section className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-end justify-between gap-3 p-5"><div><h2 className="font-bold">Daily staff attendance</h2><p className="mt-1 text-xs text-slate-500">Mark attendance for active employees. Corrections are retained in the database.</p></div><div className="flex items-end gap-3"><label className="text-sm font-medium">Date<input type="date" value={attendanceDate} onChange={(event) => { setAttendanceDate(event.target.value); setAttendanceDraft({}) }} className="form-input" /></label><button onClick={() => saveAttendance.mutate()} disabled={saveAttendance.isPending || attendanceQuery.isLoading || attendanceEmployeesQuery.isLoading || !attendanceEmployeesQuery.data?.length} className="rounded-lg bg-[#123b68] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{saveAttendance.isPending ? 'Saving…' : 'Save attendance'}</button></div></div>
        {attendanceQuery.error ? <ErrorPanel message={attendanceQuery.error.message} /> : attendanceEmployeesQuery.error ? <ErrorPanel message={attendanceEmployeesQuery.error.message} /> : !attendanceEmployeesQuery.data?.length ? <Empty text="No active employees are available to mark." /> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-slate-500"><tr><th className="px-5 py-3">Employee</th><th className="px-5 py-3">Department</th><th className="px-5 py-3">Status</th></tr></thead><tbody>{attendanceEmployeesQuery.data.map((employee) => { const recorded = attendanceQuery.data?.find((row) => row.employee_id === employee.id); return <tr key={employee.id} className="border-t border-slate-100"><td className="px-5 py-3 font-medium">{employee.first_name} {employee.last_name}<p className="text-xs text-slate-500">{employee.employee_id}</p></td><td className="px-5 py-3">{employee.department || '—'}</td><td className="px-5 py-3"><select aria-label={`Attendance status for ${employee.first_name}`} value={attendanceDraft[employee.id] ?? recorded?.status ?? 'present'} onChange={(event) => setAttendanceDraft((draft) => ({ ...draft, [employee.id]: event.target.value as EmployeeAttendance['status'] }))} className="rounded border border-slate-200 px-2 py-1"><option value="present">Present</option><option value="absent">Absent</option><option value="late">Late</option><option value="half_day">Half-day</option><option value="leave">Leave</option></select></td></tr> })}</tbody></table></div>}
      </section>
    </div>
  )
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return <label className="text-sm font-medium">{label}{children}{error && <span className="mt-1 block text-xs text-red-600">{error}</span>}</label>
}
function Empty({ text }: { text: string }) { return <div className="grid min-h-56 place-items-center text-center text-sm text-slate-500"><div><CalendarCheck className="mx-auto mb-2 text-slate-400" />{text}</div></div> }
function Loading() { return <div className="grid min-h-56 place-items-center text-sm text-slate-500">Loading employees…</div> }
function ErrorPanel({ message }: { message: string }) { return <div role="alert" className="grid min-h-56 place-items-center p-6 text-sm text-red-700">{message}</div> }
