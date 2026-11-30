import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BookOpenCheck, Plus, School, Shapes } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'
import { isSupabaseConfigured, supabase } from '../../../lib/supabase'

const yearSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(50),
  start_date: z.iso.date(),
  end_date: z.iso.date(),
}).refine((value) => value.end_date > value.start_date, {
  path: ['end_date'], message: 'End date must be after start date',
})
const classSchema = z.object({ name: z.string().trim().min(1).max(50), level: z.coerce.number().int().min(0).max(20) })
const sectionSchema = z.object({
  class_id: z.uuid(),
  name: z.string().trim().min(1).max(20),
  capacity: z.preprocess((value) => value === '' || value === undefined ? undefined : value, z.coerce.number().int().positive().optional()),
})
const subjectSchema = z.object({ name: z.string().trim().min(1).max(100), code: z.string().trim().max(20), category: z.string().trim().max(50) })
const classSubjectSchema = z.object({ class_id: z.uuid(), subject_id: z.uuid(), mandatory: z.preprocess((value) => value === 'on', z.boolean()) })
const teacherAssignmentSchema = z.object({
  employee_id: z.uuid(),
  class_id: z.uuid(),
  section_id: z.union([z.literal(''), z.uuid()]),
  subject_id: z.uuid(),
  academic_year_id: z.union([z.literal(''), z.uuid()]),
})

type Year = { id: string; name: string; start_date: string; end_date: string; is_active: boolean }
type ClassRow = { id: string; name: string; level: number; active: boolean }
type Section = { id: string; class_id: string; name: string; capacity: number | null }
type Subject = { id: string; name: string; code: string | null; category: string | null; active: boolean }
type ClassSubject = { class_id: string; subject_id: string; mandatory: boolean }
type Employee = { id: string; employee_id: string; first_name: string; last_name: string | null }
type TeacherAssignment = { id: string; employee_id: string; class_id: string; section_id: string | null; subject_id: string; academic_year_id: string | null }
type Tab = 'years' | 'classes' | 'sections' | 'subjects' | 'class-subjects' | 'teachers'

export function AcademicsPage() {
  const [tab, setTab] = useState<Tab>('years')
  const queryClient = useQueryClient()
  const yearsQuery = useQuery({
    queryKey: ['academic-years'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('academic_years').select('id,name,start_date,end_date,is_active').order('start_date', { ascending: false })
      if (error) throw error
      return data as Year[]
    },
  })
  const classesQuery = useQuery({
    queryKey: ['classes'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('classes').select('id,name,level,active').order('level')
      if (error) throw error
      return data as ClassRow[]
    },
  })
  const sectionsQuery = useQuery({
    queryKey: ['sections'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('sections').select('id,class_id,name,capacity').order('name')
      if (error) throw error
      return data as Section[]
    },
  })
  const subjectsQuery = useQuery({
    queryKey: ['subjects'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('subjects').select('id,name,code,category,active').order('name')
      if (error) throw error
      return data as Subject[]
    },
  })
  const classSubjectsQuery = useQuery({
    queryKey: ['class-subjects'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('class_subjects').select('class_id,subject_id,mandatory').order('class_id')
      if (error) throw error
      return data as ClassSubject[]
    },
  })
  const employeesQuery = useQuery({
    queryKey: ['academic-employees'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('employees').select('id,employee_id,first_name,last_name').eq('employment_status', 'active').order('first_name').limit(500)
      if (error) throw error
      return data as Employee[]
    },
  })
  const teacherAssignmentsQuery = useQuery({
    queryKey: ['teacher-assignments'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('teacher_assignments').select('id,employee_id,class_id,section_id,subject_id,academic_year_id').order('class_id')
      if (error) throw error
      return data as TeacherAssignment[]
    },
  })

  const createYear = useMutation({
    mutationFn: async (value: z.infer<typeof yearSchema>) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.from('academic_years').insert(value)
      if (error) throw error
    },
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['academic-years'] }); toast.success('Academic year created') },
    onError: (error) => toast.error(error.message),
  })
  const activateYear = useMutation({
    mutationFn: async (id: string) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.rpc('set_active_academic_year', { p_academic_year_id: id })
      if (error) throw error
    },
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['academic-years'] }); toast.success('Active academic year changed') },
    onError: (error) => toast.error(error.message),
  })
  const createClass = useMutation({
    mutationFn: async (value: z.infer<typeof classSchema>) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.from('classes').insert(value)
      if (error) throw error
    },
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['classes'] }); toast.success('Class created') },
    onError: (error) => toast.error(error.message),
  })
  const setClassActive = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.from('classes').update({ active }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['classes'] }) },
    onError: (error) => toast.error(error.message),
  })
  const createSection = useMutation({
    mutationFn: async (value: z.infer<typeof sectionSchema>) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.from('sections').insert({ ...value, capacity: value.capacity || null })
      if (error) throw error
    },
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['sections'] }); toast.success('Section created') },
    onError: (error) => toast.error(error.message),
  })
  const createSubject = useMutation({
    mutationFn: async (value: z.infer<typeof subjectSchema>) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.from('subjects').insert({ ...value, code: value.code || null, category: value.category || null })
      if (error) throw error
    },
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['subjects'] }); toast.success('Subject created') },
    onError: (error) => toast.error(error.message),
  })
  const setSubjectActive = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.from('subjects').update({ active }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['subjects'] }) },
    onError: (error) => toast.error(error.message),
  })
  const addClassSubject = useMutation({
    mutationFn: async (value: z.infer<typeof classSubjectSchema>) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.from('class_subjects').insert(value)
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['class-subjects'] }); toast.success('Subject assigned to class') },
    onError: (error) => toast.error(error.message),
  })
  const removeClassSubject = useMutation({
    mutationFn: async ({ class_id, subject_id }: { class_id: string; subject_id: string }) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.from('class_subjects').delete().eq('class_id', class_id).eq('subject_id', subject_id)
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['class-subjects'] }); toast.success('Class subject removed') },
    onError: (error) => toast.error(error.message),
  })
  const addTeacherAssignment = useMutation({
    mutationFn: async (value: z.infer<typeof teacherAssignmentSchema>) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.from('teacher_assignments').insert({
        ...value, section_id: value.section_id || null, academic_year_id: value.academic_year_id || null,
      })
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['teacher-assignments'] }); toast.success('Teacher assignment created') },
    onError: (error) => toast.error(error.message),
  })
  const removeTeacherAssignment = useMutation({
    mutationFn: async (id: string) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.from('teacher_assignments').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['teacher-assignments'] }); toast.success('Teacher assignment removed') },
    onError: (error) => toast.error(error.message),
  })

  function submit<T extends z.ZodType>(event: FormEvent<HTMLFormElement>, schema: T, onValid: (value: z.output<T>) => void) {
    event.preventDefault()
    const result = schema.safeParse(Object.fromEntries(new FormData(event.currentTarget)))
    if (!result.success) {
      toast.error(result.error.issues[0]?.message ?? 'Check the form fields')
      return
    }
    onValid(result.data)
  }

  const className = (id: string) => classesQuery.data?.find((row) => row.id === id)?.name ?? 'Unknown class'
  const subjectName = (id: string) => subjectsQuery.data?.find((row) => row.id === id)?.name ?? 'Unknown subject'
  const employeeName = (id: string) => {
    const employee = employeesQuery.data?.find((row) => row.id === id)
    return employee ? `${employee.first_name} ${employee.last_name ?? ''} · ${employee.employee_id}` : 'Unknown teacher'
  }
  const anyError = yearsQuery.error ?? classesQuery.error ?? sectionsQuery.error ?? subjectsQuery.error ?? classSubjectsQuery.error ?? employeesQuery.error ?? teacherAssignmentsQuery.error

  return (
    <div>
      <header><h1 className="text-2xl font-bold">Academics</h1><p className="mt-1 text-sm text-slate-500">Configure school years, classes, sections, and subjects.</p></header>
      <div className="mt-6 flex flex-wrap gap-2">{([
        ['years', 'Academic years'], ['classes', 'Classes'], ['sections', 'Sections'], ['subjects', 'Subjects'], ['class-subjects', 'Class subjects'], ['teachers', 'Teacher assignments'],
      ] as const).map(([value, label]) => <button key={value} onClick={() => setTab(value)} className={`rounded-lg px-4 py-2 text-sm font-medium ${tab === value ? 'bg-[#123b68] text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}>{label}</button>)}</div>
      {!isSupabaseConfigured && <EmptyPanel text="Connect Supabase to manage academic setup." />}
      {anyError && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-4 text-sm text-red-700">{anyError.message}</p>}

      {tab === 'years' && isSupabaseConfigured && <section className="mt-5 grid gap-5 lg:grid-cols-[.8fr_1.2fr]">
        <form onSubmit={(event) => submit(event, yearSchema, (value) => createYear.mutate(value))} className="h-fit rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Add academic year</h2><div className="mt-4 space-y-3"><Input label="Name" name="name" placeholder="2026–27" /><Input label="Start date" name="start_date" type="date" /><Input label="End date" name="end_date" type="date" /></div><SubmitButton pending={createYear.isPending} text="Create academic year" /></form>
        <div className="rounded-xl border border-slate-200 bg-white"><ListHeader title="Academic years" /><div className="divide-y divide-slate-100">{yearsQuery.data?.map((year) => <div key={year.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-semibold">{year.name}{year.is_active && <span className="ml-2 rounded-full bg-emerald-50 px-2 py-1 text-xs text-emerald-700">Active</span>}</p><p className="mt-1 text-xs text-slate-500">{year.start_date} – {year.end_date}</p></div>{!year.is_active && <button onClick={() => activateYear.mutate(year.id)} disabled={activateYear.isPending} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium">Set active</button>}</div>)}{!yearsQuery.data?.length && <EmptyPanel text="No academic years configured." />}</div></div>
      </section>}

      {tab === 'classes' && isSupabaseConfigured && <section className="mt-5 grid gap-5 lg:grid-cols-[.8fr_1.2fr]">
        <form onSubmit={(event) => submit(event, classSchema, (value) => createClass.mutate(value))} className="h-fit rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Add class</h2><div className="mt-4 space-y-3"><Input label="Class name" name="name" placeholder="Class 1 / Nursery" /><Input label="Level (Nursery = 0)" name="level" type="number" min="0" max="20" /></div><SubmitButton pending={createClass.isPending} text="Create class" /></form>
        <div className="rounded-xl border border-slate-200 bg-white"><ListHeader title="Classes" />{classesQuery.data?.map((row) => <div key={row.id} className="flex items-center justify-between border-t border-slate-100 p-4"><div className="flex items-center gap-3"><School size={18} className="text-blue-700" /><div><p className="font-semibold">{row.name}</p><p className="text-xs text-slate-500">Level {row.level}</p></div></div><button onClick={() => setClassActive.mutate({ id: row.id, active: !row.active })} className={`rounded-full px-3 py-1 text-xs font-medium ${row.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{row.active ? 'Active' : 'Inactive'} · toggle</button></div>)}</div>
      </section>}

      {tab === 'sections' && isSupabaseConfigured && <section className="mt-5 grid gap-5 lg:grid-cols-[.8fr_1.2fr]">
        <form onSubmit={(event) => submit(event, sectionSchema, (value) => createSection.mutate(value))} className="h-fit rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Add section</h2><div className="mt-4 space-y-3"><label className="block text-sm font-medium">Class<select name="class_id" className="form-input" required><option value="">Select class</option>{classesQuery.data?.filter((row) => row.active).map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label><Input label="Section name" name="name" placeholder="A" /><Input label="Capacity (optional)" name="capacity" type="number" min="1" /></div><SubmitButton pending={createSection.isPending} text="Create section" /></form>
        <div className="rounded-xl border border-slate-200 bg-white"><ListHeader title="Sections" />{sectionsQuery.data?.map((row) => <div key={row.id} className="flex items-center justify-between border-t border-slate-100 p-4"><div className="flex items-center gap-3"><Shapes size={18} className="text-teal-700" /><p className="font-semibold">{className(row.class_id)} · {row.name}</p></div><span className="text-xs text-slate-500">{row.capacity ? `${row.capacity} seats` : 'No capacity limit'}</span></div>)}</div>
      </section>}

      {tab === 'subjects' && isSupabaseConfigured && <section className="mt-5 grid gap-5 lg:grid-cols-[.8fr_1.2fr]">
        <form onSubmit={(event) => submit(event, subjectSchema, (value) => createSubject.mutate(value))} className="h-fit rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Add subject</h2><div className="mt-4 space-y-3"><Input label="Subject name" name="name" /><Input label="Subject code" name="code" /><Input label="Category" name="category" placeholder="Core / Language / Elective" /></div><SubmitButton pending={createSubject.isPending} text="Create subject" /></form>
        <div className="rounded-xl border border-slate-200 bg-white"><ListHeader title="Subjects" />{subjectsQuery.data?.map((row) => <div key={row.id} className="flex items-center justify-between border-t border-slate-100 p-4"><div className="flex items-center gap-3"><BookOpenCheck size={18} className="text-indigo-700" /><div><p className="font-semibold">{row.name}</p><p className="text-xs text-slate-500">{row.code || 'No code'} · {row.category || 'Uncategorized'}</p></div></div><button onClick={() => setSubjectActive.mutate({ id: row.id, active: !row.active })} className={`rounded-full px-3 py-1 text-xs font-medium ${row.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{row.active ? 'Active' : 'Inactive'}</button></div>)}</div>
      </section>}

      {tab === 'class-subjects' && isSupabaseConfigured && <section className="mt-5 grid gap-5 lg:grid-cols-[.8fr_1.2fr]">
        <form onSubmit={(event) => submit(event, classSubjectSchema, (value) => addClassSubject.mutate(value))} className="h-fit rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Assign subject to class</h2><div className="mt-4 space-y-3"><label className="block text-sm font-medium">Class<select name="class_id" className="form-input" required><option value="">Select class</option>{classesQuery.data?.filter((row) => row.active).map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label><label className="block text-sm font-medium">Subject<select name="subject_id" className="form-input" required><option value="">Select subject</option>{subjectsQuery.data?.filter((row) => row.active).map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label><label className="flex items-center gap-2 text-sm"><input name="mandatory" type="checkbox" defaultChecked />Mandatory subject</label></div><SubmitButton pending={addClassSubject.isPending} text="Assign subject" /></form>
        <div className="rounded-xl border border-slate-200 bg-white"><ListHeader title="Subjects by class" />{!classSubjectsQuery.data?.length ? <EmptyPanel text="No class-wise subjects assigned." /> : classSubjectsQuery.data.map((row) => <div key={`${row.class_id}-${row.subject_id}`} className="flex items-center justify-between border-t border-slate-100 p-4"><div><p className="font-semibold">{className(row.class_id)} · {subjectName(row.subject_id)}</p><p className="text-xs text-slate-500">{row.mandatory ? 'Mandatory' : 'Optional'}</p></div><button onClick={() => removeClassSubject.mutate({ class_id: row.class_id, subject_id: row.subject_id })} className="rounded border border-slate-200 px-2 py-1 text-xs">Remove</button></div>)}</div>
      </section>}

      {tab === 'teachers' && isSupabaseConfigured && <section className="mt-5 grid gap-5 lg:grid-cols-[.8fr_1.2fr]">
        <form onSubmit={(event) => submit(event, teacherAssignmentSchema, (value) => addTeacherAssignment.mutate(value))} className="h-fit rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Assign teacher</h2><div className="mt-4 space-y-3"><label className="block text-sm font-medium">Teacher<select name="employee_id" className="form-input" required><option value="">Select teacher</option>{employeesQuery.data?.map((row) => <option key={row.id} value={row.id}>{employeeName(row.id)}</option>)}</select></label><label className="block text-sm font-medium">Class<select name="class_id" className="form-input" required><option value="">Select class</option>{classesQuery.data?.filter((row) => row.active).map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label><label className="block text-sm font-medium">Section<select name="section_id" className="form-input"><option value="">All sections</option>{sectionsQuery.data?.map((row) => <option key={row.id} value={row.id}>{className(row.class_id)} · {row.name}</option>)}</select></label><label className="block text-sm font-medium">Subject<select name="subject_id" className="form-input" required><option value="">Select subject</option>{subjectsQuery.data?.filter((row) => row.active).map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label><label className="block text-sm font-medium">Academic year<select name="academic_year_id" className="form-input"><option value="">All years</option>{yearsQuery.data?.map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}</select></label></div><SubmitButton pending={addTeacherAssignment.isPending} text="Save assignment" /></form>
        <div className="rounded-xl border border-slate-200 bg-white"><ListHeader title="Teacher assignments" />{!teacherAssignmentsQuery.data?.length ? <EmptyPanel text="No teacher assignments configured." /> : teacherAssignmentsQuery.data.map((row) => <div key={row.id} className="flex items-center justify-between gap-3 border-t border-slate-100 p-4"><div><p className="font-semibold">{employeeName(row.employee_id)}</p><p className="text-xs text-slate-500">{className(row.class_id)}{row.section_id ? ` · ${sectionsQuery.data?.find((section) => section.id === row.section_id)?.name ?? 'Section'}` : ''} · {subjectName(row.subject_id)}</p><p className="text-xs text-slate-400">{yearsQuery.data?.find((year) => year.id === row.academic_year_id)?.name ?? 'All years'}</p></div><button onClick={() => removeTeacherAssignment.mutate(row.id)} className="rounded border border-slate-200 px-2 py-1 text-xs">Remove</button></div>)}</div>
      </section>}
    </div>
  )
}

function Input({ label, name, type = 'text', ...props }: { label: string; name: string; type?: string; placeholder?: string; min?: string; max?: string }) {
  return <label className="block text-sm font-medium">{label}<input name={name} type={type} className="form-input" {...props} /></label>
}

function SubmitButton({ pending, text }: { pending: boolean; text: string }) {
  return <button disabled={pending} className="mt-5 flex items-center gap-2 rounded-lg bg-[#123b68] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"><Plus size={16} />{pending ? 'Saving…' : text}</button>
}

function ListHeader({ title }: { title: string }) {
  return <h2 className="p-4 font-bold">{title}</h2>
}

function EmptyPanel({ text }: { text: string }) {
  return <p className="mt-4 p-6 text-center text-sm text-slate-500">{text}</p>
}
