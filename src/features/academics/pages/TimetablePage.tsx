import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, Plus, Trash2 } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { isSupabaseConfigured, supabase } from '../../../lib/supabase'

const periodSchema = z.object({
  name: z.string().trim().min(1).max(50),
  start_time: z.iso.time({ precision: -1 }),
  end_time: z.iso.time({ precision: -1 }),
  sort_order: z.coerce.number().int().min(0),
  is_break: z.boolean(),
}).refine((value) => value.end_time > value.start_time, { path: ['end_time'], message: 'End must be after start' })
const classroomSchema = z.object({ name: z.string().trim().min(1).max(50), capacity: z.preprocess((value) => value === '' || value === undefined ? undefined : value, z.coerce.number().int().positive().optional()) })
const timetableSchema = z.object({
  academic_year_id: z.uuid(),
  class_id: z.uuid(),
  section_id: z.union([z.literal(''), z.uuid()]),
  name: z.string().trim().min(1).max(100),
})
const entrySchema = z.object({
  timetable_id: z.uuid(),
  period_id: z.uuid(),
  weekday: z.coerce.number().int().min(1).max(7),
  subject_id: z.union([z.literal(''), z.uuid()]),
  employee_id: z.union([z.literal(''), z.uuid()]),
  classroom_id: z.union([z.literal(''), z.uuid()]),
})
type Period = { id: string; name: string; start_time: string; end_time: string; sort_order: number; is_break: boolean }
type Classroom = { id: string; name: string; capacity: number | null }
type AcademicYear = { id: string; name: string }
type ClassRow = { id: string; name: string }
type Section = { id: string; class_id: string; name: string }
type Subject = { id: string; name: string }
type Employee = { id: string; first_name: string; last_name: string | null }
type Timetable = { id: string; academic_year_id: string; class_id: string; section_id: string | null; name: string; published: boolean }
type Entry = { id: string; timetable_id: string; period_id: string; weekday: number; subject_id: string | null; employee_id: string | null; classroom_id: string | null }
const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export function TimetablePage() {
  const queryClient = useQueryClient()
  const periodForm = useForm({ resolver: zodResolver(periodSchema), defaultValues: { name: '', start_time: '', end_time: '', sort_order: 1, is_break: false } })
  const classroomForm = useForm({ resolver: zodResolver(classroomSchema), defaultValues: { name: '', capacity: '' } })
  const timetableForm = useForm({ resolver: zodResolver(timetableSchema), defaultValues: { academic_year_id: '', class_id: '', section_id: '', name: 'Weekly timetable' } })
  const entryForm = useForm({ resolver: zodResolver(entrySchema), defaultValues: { timetable_id: '', period_id: '', weekday: 1, subject_id: '', employee_id: '', classroom_id: '' } })
  const selectedTimetable = useWatch({ control: entryForm.control, name: 'timetable_id' })

  const periodsQuery = useQuery({ queryKey: ['periods'], enabled: isSupabaseConfigured, queryFn: async () => {
    if (!supabase) throw new Error('Supabase is not configured')
    const { data, error } = await supabase.from('periods').select('id,name,start_time,end_time,sort_order,is_break').order('sort_order')
    if (error) throw error
    return data as Period[]
  } })
  const roomsQuery = useQuery({ queryKey: ['classrooms'], enabled: isSupabaseConfigured, queryFn: async () => {
    if (!supabase) throw new Error('Supabase is not configured')
    const { data, error } = await supabase.from('classrooms').select('id,name,capacity').eq('active', true).order('name')
    if (error) throw error
    return data as Classroom[]
  } })
  const yearsQuery = useQuery({ queryKey: ['academic-years'], enabled: isSupabaseConfigured, queryFn: async () => {
    if (!supabase) throw new Error('Supabase is not configured')
    const { data, error } = await supabase.from('academic_years').select('id,name').order('start_date', { ascending: false })
    if (error) throw error
    return data as AcademicYear[]
  } })
  const classesQuery = useQuery({ queryKey: ['classes'], enabled: isSupabaseConfigured, queryFn: async () => {
    if (!supabase) throw new Error('Supabase is not configured')
    const { data, error } = await supabase.from('classes').select('id,name').eq('active', true).order('level')
    if (error) throw error
    return data as ClassRow[]
  } })
  const sectionsQuery = useQuery({ queryKey: ['timetable-sections'], enabled: isSupabaseConfigured, queryFn: async () => {
    if (!supabase) throw new Error('Supabase is not configured')
    const { data, error } = await supabase.from('sections').select('id,class_id,name').order('name')
    if (error) throw error
    return data as Section[]
  } })
  const subjectsQuery = useQuery({ queryKey: ['subjects'], enabled: isSupabaseConfigured, queryFn: async () => {
    if (!supabase) throw new Error('Supabase is not configured')
    const { data, error } = await supabase.from('subjects').select('id,name').eq('active', true).order('name')
    if (error) throw error
    return data as Subject[]
  } })
  const employeesQuery = useQuery({ queryKey: ['timetable-employees'], enabled: isSupabaseConfigured, queryFn: async () => {
    if (!supabase) throw new Error('Supabase is not configured')
    const { data, error } = await supabase.from('employees').select('id,first_name,last_name').eq('employment_status', 'active').order('first_name').limit(500)
    if (error) throw error
    return data as Employee[]
  } })
  const timetablesQuery = useQuery({ queryKey: ['timetables'], enabled: isSupabaseConfigured, queryFn: async () => {
    if (!supabase) throw new Error('Supabase is not configured')
    const { data, error } = await supabase.from('timetables').select('id,academic_year_id,class_id,section_id,name,published').order('name')
    if (error) throw error
    return data as Timetable[]
  } })
  const entriesQuery = useQuery({ queryKey: ['timetable-entries', selectedTimetable], enabled: isSupabaseConfigured && Boolean(selectedTimetable), queryFn: async () => {
    if (!supabase) throw new Error('Supabase is not configured')
    const { data, error } = await supabase.from('timetable_entries').select('id,timetable_id,period_id,weekday,subject_id,employee_id,classroom_id').eq('timetable_id', selectedTimetable)
    if (error) throw error
    return data as Entry[]
  } })

  const addPeriod = useMutation({ mutationFn: async (value: z.infer<typeof periodSchema>) => {
    if (!supabase) throw new Error('Supabase is not configured')
    const { error } = await supabase.from('periods').insert(value)
    if (error) throw error
  }, onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['periods'] }); periodForm.reset({ name: '', start_time: '', end_time: '', sort_order: 1, is_break: false }); toast.success('Period added') }, onError: (error) => toast.error(error.message) })
  const addClassroom = useMutation({ mutationFn: async (value: z.infer<typeof classroomSchema>) => {
    if (!supabase) throw new Error('Supabase is not configured')
    const { error } = await supabase.from('classrooms').insert({ ...value, capacity: value.capacity ?? null })
    if (error) throw error
  }, onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['classrooms'] }); classroomForm.reset({ name: '', capacity: '' }); toast.success('Classroom added') }, onError: (error) => toast.error(error.message) })
  const addTimetable = useMutation({ mutationFn: async (value: z.infer<typeof timetableSchema>) => {
    if (!supabase) throw new Error('Supabase is not configured')
    const { data, error } = await supabase.from('timetables').insert({ ...value, section_id: value.section_id || null }).select('id').single()
    if (error) throw error
    return data
  }, onSuccess: async (value) => { await queryClient.invalidateQueries({ queryKey: ['timetables'] }); entryForm.setValue('timetable_id', value.id); toast.success('Timetable created') }, onError: (error) => toast.error(error.message) })
  const addEntry = useMutation({ mutationFn: async (value: z.infer<typeof entrySchema>) => {
    if (!supabase) throw new Error('Supabase is not configured')
    const { error } = await supabase.from('timetable_entries').insert({
      ...value, subject_id: value.subject_id || null, employee_id: value.employee_id || null, classroom_id: value.classroom_id || null,
    })
    if (error) throw error
  }, onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['timetable-entries', selectedTimetable] }); toast.success('Timetable entry added') }, onError: (error) => toast.error(error.message) })
  const deleteEntry = useMutation({ mutationFn: async (id: string) => {
    if (!supabase) throw new Error('Supabase is not configured')
    const { error } = await supabase.from('timetable_entries').delete().eq('id', id)
    if (error) throw error
  }, onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['timetable-entries', selectedTimetable] }); toast.success('Entry removed') }, onError: (error) => toast.error(error.message) })
  const publishTimetable = useMutation({ mutationFn: async ({ id, published }: { id: string; published: boolean }) => {
    if (!supabase) throw new Error('Supabase is not configured')
    const { error } = await supabase.from('timetables').update({ published }).eq('id', id)
    if (error) throw error
  }, onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['timetables'] }); toast.success('Timetable publication updated') }, onError: (error) => toast.error(error.message) })

  const className = (id: string) => classesQuery.data?.find((row) => row.id === id)?.name ?? 'Unknown class'
  const sectionName = (id: string | null) => id ? sectionsQuery.data?.find((row) => row.id === id)?.name ?? 'Unknown section' : 'All sections'
  const periodName = (id: string) => periodsQuery.data?.find((row) => row.id === id)
  const subjectName = (id: string | null) => id ? subjectsQuery.data?.find((row) => row.id === id)?.name ?? 'Unknown subject' : 'Break / free period'
  const employeeName = (id: string | null) => id ? employeesQuery.data?.find((row) => row.id === id) : null
  const roomName = (id: string | null) => id ? roomsQuery.data?.find((row) => row.id === id)?.name ?? 'Unknown room' : '—'
  const chosenClassId = useWatch({ control: timetableForm.control, name: 'class_id' })

  return (
    <div>
      <header><h1 className="text-2xl font-bold">Timetable management</h1><p className="mt-1 text-sm text-slate-500">Build weekly class schedules with database-checked teacher, room, and class conflict protection.</p></header>
      {!isSupabaseConfigured && <Empty text="Connect Supabase to manage timetables." />}
      <section className="mt-6 grid gap-5 xl:grid-cols-3">
        <form onSubmit={periodForm.handleSubmit((value) => addPeriod.mutate(value))} className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Periods and breaks</h2><div className="mt-4 space-y-3"><Field label="Name"><input {...periodForm.register('name')} className="form-input" placeholder="Period 1 / Break" /></Field><Field label="Start time"><input {...periodForm.register('start_time')} type="time" className="form-input" /></Field><Field label="End time"><input {...periodForm.register('end_time')} type="time" className="form-input" /></Field><Field label="Order"><input {...periodForm.register('sort_order')} type="number" min="0" className="form-input" /></Field><label className="flex items-center gap-2 text-sm"><input {...periodForm.register('is_break')} type="checkbox" />Break period</label></div><Submit pending={addPeriod.isPending} text="Add period" /></form>
        <form onSubmit={classroomForm.handleSubmit((value) => addClassroom.mutate(value))} className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Classrooms</h2><div className="mt-4 space-y-3"><Field label="Room name"><input {...classroomForm.register('name')} className="form-input" /></Field><Field label="Capacity (optional)"><input {...classroomForm.register('capacity')} type="number" min="1" className="form-input" /></Field></div><Submit pending={addClassroom.isPending} text="Add classroom" /><p className="mt-4 text-xs text-slate-500">{roomsQuery.data?.map((room) => room.name).join(' · ') || 'No rooms configured.'}</p></form>
        <form onSubmit={timetableForm.handleSubmit((value) => addTimetable.mutate(value))} className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Create weekly timetable</h2><div className="mt-4 space-y-3"><label className="block text-sm font-medium">Academic year<select {...timetableForm.register('academic_year_id')} className="form-input"><option value="">Select year</option>{yearsQuery.data?.map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}</select></label><label className="block text-sm font-medium">Class<select {...timetableForm.register('class_id')} className="form-input"><option value="">Select class</option>{classesQuery.data?.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label><label className="block text-sm font-medium">Section<select {...timetableForm.register('section_id')} className="form-input"><option value="">All sections</option>{sectionsQuery.data?.filter((row) => row.class_id === chosenClassId).map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label><Field label="Name"><input {...timetableForm.register('name')} className="form-input" /></Field></div><Submit pending={addTimetable.isPending} text="Create timetable" /></form>
      </section>
      <section className="mt-5 grid gap-5 xl:grid-cols-[.8fr_1.2fr]">
        <form onSubmit={entryForm.handleSubmit((value) => addEntry.mutate(value))} className="h-fit rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Add schedule entry</h2><div className="mt-4 space-y-3"><label className="block text-sm font-medium">Timetable<select {...entryForm.register('timetable_id')} className="form-input"><option value="">Select timetable</option>{timetablesQuery.data?.map((table) => <option key={table.id} value={table.id}>{className(table.class_id)} · {sectionName(table.section_id)} · {table.name}</option>)}</select></label><label className="block text-sm font-medium">Weekday<select {...entryForm.register('weekday')} className="form-input">{weekdays.map((day, index) => <option key={day} value={index + 1}>{day}</option>)}</select></label><label className="block text-sm font-medium">Period<select {...entryForm.register('period_id')} className="form-input"><option value="">Select period</option>{periodsQuery.data?.map((period) => <option key={period.id} value={period.id}>{period.name} · {period.start_time.slice(0, 5)}–{period.end_time.slice(0, 5)}{period.is_break ? ' · break' : ''}</option>)}</select></label><label className="block text-sm font-medium">Subject (optional for break)<select {...entryForm.register('subject_id')} className="form-input"><option value="">Break / free period</option>{subjectsQuery.data?.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></label><label className="block text-sm font-medium">Teacher<select {...entryForm.register('employee_id')} className="form-input"><option value="">Unassigned</option>{employeesQuery.data?.map((employee) => <option key={employee.id} value={employee.id}>{employee.first_name} {employee.last_name}</option>)}</select></label><label className="block text-sm font-medium">Room<select {...entryForm.register('classroom_id')} className="form-input"><option value="">Unassigned</option>{roomsQuery.data?.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}</select></label></div><Submit pending={addEntry.isPending} text="Add entry" /></form>
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white"><div className="flex flex-wrap items-center justify-between gap-3 p-5"><h2 className="font-bold">Weekly schedule</h2>{selectedTimetable && <button onClick={() => publishTimetable.mutate({ id: selectedTimetable, published: !timetablesQuery.data?.find((table) => table.id === selectedTimetable)?.published })} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium">{timetablesQuery.data?.find((table) => table.id === selectedTimetable)?.published ? 'Unpublish' : 'Publish timetable'}</button>}</div>{!selectedTimetable ? <Empty text="Select a timetable in the entry form." /> : entriesQuery.isLoading ? <Empty text="Loading timetable…" /> : entriesQuery.error ? <ErrorPanel message={entriesQuery.error.message} /> : !entriesQuery.data?.length ? <Empty text="No entries added yet." /> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-slate-500"><tr><th className="px-4 py-3">Day</th><th className="px-4 py-3">Period</th><th className="px-4 py-3">Subject</th><th className="px-4 py-3">Teacher / room</th><th className="px-4 py-3"></th></tr></thead><tbody>{[...entriesQuery.data].sort((a, b) => a.weekday - b.weekday || (periodName(a.period_id)?.sort_order ?? 0) - (periodName(b.period_id)?.sort_order ?? 0)).map((entry) => { const period = periodName(entry.period_id); const teacher = employeeName(entry.employee_id); return <tr key={entry.id} className="border-t border-slate-100"><td className="px-4 py-3">{weekdays[entry.weekday - 1]}</td><td className="px-4 py-3">{period?.name}<p className="text-xs text-slate-500">{period?.start_time.slice(0, 5)}–{period?.end_time.slice(0, 5)}</p></td><td className="px-4 py-3">{subjectName(entry.subject_id)}</td><td className="px-4 py-3">{teacher ? `${teacher.first_name} ${teacher.last_name ?? ''}` : '—'}<p className="text-xs text-slate-500">{roomName(entry.classroom_id)}</p></td><td className="px-4 py-3"><button onClick={() => deleteEntry.mutate(entry.id)} aria-label="Remove timetable entry" className="rounded p-1.5 text-red-600 hover:bg-red-50"><Trash2 size={15} /></button></td></tr> })}</tbody></table></div>}</div>
      </section>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="block text-sm font-medium">{label}{children}</label> }
function Submit({ pending, text }: { pending: boolean; text: string }) { return <button disabled={pending} className="mt-5 flex items-center gap-2 rounded-lg bg-[#123b68] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><Plus size={16} />{pending ? 'Saving…' : text}</button> }
function Empty({ text }: { text: string }) { return <div className="grid min-h-32 place-items-center p-5 text-center text-sm text-slate-500"><div><CalendarDays className="mx-auto mb-2 text-slate-400" />{text}</div></div> }
function ErrorPanel({ message }: { message: string }) { return <p role="alert" className="p-5 text-sm text-red-700">{message}</p> }
