import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Plus } from 'lucide-react'
import { useForm, useWatch, type FieldValues, type Path, type UseFormRegister } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { useAuth } from '../../../app/providers/auth-context'
import { isSupabaseConfigured, supabase } from '../../../lib/supabase'

const curriculumSchema = z.object({
  academic_year_id: z.uuid(),
  class_id: z.uuid(),
  subject_id: z.uuid(),
  title: z.string().trim().min(2).max(150),
  description: z.string().trim().max(2000),
})
const lessonSchema = z.object({
  academic_year_id: z.uuid(),
  class_id: z.uuid(),
  section_id: z.union([z.literal(''), z.uuid()]),
  subject_id: z.uuid(),
  title: z.string().trim().min(2).max(150),
  learning_objectives: z.string().trim().max(2000),
  planned_date: z.iso.date(),
})
const assignmentSchema = z.object({
  title: z.string().trim().min(2).max(150),
  instructions: z.string().trim().max(5000),
  class_id: z.uuid(),
  section_id: z.union([z.literal(''), z.uuid()]),
  subject_id: z.uuid(),
  due_at: z.string().refine((value) => !value || !Number.isNaN(Date.parse(value)), 'Enter a valid due date'),
})

type Option = { id: string; name: string }
type Section = { id: string; class_id: string; name: string }
type CurriculumUnit = { id: string; title: string; class_id: string; subject_id: string; sort_order: number }
type LessonPlan = { id: string; title: string; class_id: string; section_id: string | null; subject_id: string; planned_date: string; completed_at: string | null }
type Assignment = { id: string; title: string; class_id: string; subject_id: string | null; due_at: string | null; created_at: string }

export function LearningPage() {
  const { user, permissions } = useAuth()
  const canManageCurriculum = permissions.includes('curriculum.manage')
  const canManageAssignments = permissions.includes('assignments.manage') || permissions.includes('academics.manage')
  const queryClient = useQueryClient()
  const curriculumForm = useForm({ resolver: zodResolver(curriculumSchema), defaultValues: { academic_year_id: '', class_id: '', subject_id: '', title: '', description: '' } })
  const lessonForm = useForm({ resolver: zodResolver(lessonSchema), defaultValues: { academic_year_id: '', class_id: '', section_id: '', subject_id: '', title: '', learning_objectives: '', planned_date: '' } })
  const assignmentForm = useForm({ resolver: zodResolver(assignmentSchema), defaultValues: { title: '', instructions: '', class_id: '', section_id: '', subject_id: '', due_at: '' } })
  const lessonClassId = useWatch({ control: lessonForm.control, name: 'class_id' })
  const assignmentClassId = useWatch({ control: assignmentForm.control, name: 'class_id' })

  const yearsQuery = useQuery({
    queryKey: ['academic-years'],
    enabled: isSupabaseConfigured && (canManageCurriculum || canManageAssignments),
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('academic_years').select('id,name').order('start_date', { ascending: false })
      if (error) throw error
      return data as Option[]
    },
  })
  const classesQuery = useQuery({
    queryKey: ['classes'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('classes').select('id,name').eq('active', true).order('level')
      if (error) throw error
      return data as Option[]
    },
  })
  const subjectsQuery = useQuery({
    queryKey: ['subjects'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('subjects').select('id,name').eq('active', true).order('name')
      if (error) throw error
      return data as Option[]
    },
  })
  const sectionsQuery = useQuery({
    queryKey: ['sections'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('sections').select('id,class_id,name').order('name')
      if (error) throw error
      return data as Section[]
    },
  })
  const unitsQuery = useQuery({
    queryKey: ['curriculum-units'],
    enabled: isSupabaseConfigured && canManageCurriculum,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('curriculum_units').select('id,title,class_id,subject_id,sort_order').order('sort_order')
      if (error) throw error
      return data as CurriculumUnit[]
    },
  })
  const lessonsQuery = useQuery({
    queryKey: ['lesson-plans'],
    enabled: isSupabaseConfigured && canManageAssignments,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('lesson_plans').select('id,title,class_id,section_id,subject_id,planned_date,completed_at').order('planned_date', { ascending: false }).limit(200)
      if (error) throw error
      return data as LessonPlan[]
    },
  })
  const assignmentsQuery = useQuery({
    queryKey: ['assignments'],
    enabled: isSupabaseConfigured && canManageAssignments,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('assignments').select('id,title,class_id,subject_id,due_at,created_at').order('created_at', { ascending: false }).limit(200)
      if (error) throw error
      return data as Assignment[]
    },
  })

  const addCurriculumUnit = useMutation({
    mutationFn: async (value: z.infer<typeof curriculumSchema>) => {
      if (!supabase || !user) throw new Error('Sign in before saving curriculum')
      const { error } = await supabase.from('curriculum_units').insert({ ...value, description: value.description || null, created_by: user.id })
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['curriculum-units'] }); curriculumForm.reset(); toast.success('Curriculum unit saved') },
    onError: (error) => toast.error(error.message),
  })
  const addLessonPlan = useMutation({
    mutationFn: async (value: z.infer<typeof lessonSchema>) => {
      if (!supabase || !user) throw new Error('Sign in before saving a lesson plan')
      const { error } = await supabase.from('lesson_plans').insert({
        ...value, section_id: value.section_id || null,
        learning_objectives: value.learning_objectives || null, created_by: user.id,
      })
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['lesson-plans'] }); lessonForm.reset(); toast.success('Lesson plan scheduled') },
    onError: (error) => toast.error(error.message),
  })
  const markLessonComplete = useMutation({
    mutationFn: async ({ id, completed }: { id: string; completed: boolean }) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.from('lesson_plans').update({ completed_at: completed ? null : new Date().toISOString() }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['lesson-plans'] }) },
    onError: (error) => toast.error(error.message),
  })
  const addAssignment = useMutation({
    mutationFn: async (value: z.infer<typeof assignmentSchema>) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.from('assignments').insert({
        ...value,
        section_id: value.section_id || null,
        subject_id: value.subject_id || null,
        instructions: value.instructions || null,
        due_at: value.due_at ? new Date(value.due_at).toISOString() : null,
      })
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['assignments'] }); assignmentForm.reset(); toast.success('Assignment published') },
    onError: (error) => toast.error(error.message),
  })

  const className = (id: string) => classesQuery.data?.find((item) => item.id === id)?.name ?? 'Unknown class'
  const subjectName = (id: string | null) => subjectsQuery.data?.find((item) => item.id === id)?.name ?? 'Unknown subject'

  return (
    <div>
      <header><h1 className="text-2xl font-bold">Curriculum & learning</h1><p className="mt-1 text-sm text-slate-500">Plan syllabus coverage, schedule lessons, and publish class assignments.</p></header>
      {!isSupabaseConfigured && <Notice text="Connect Supabase to manage learning records." />}
      <div className="mt-6 grid gap-5 xl:grid-cols-3">
        {canManageCurriculum && <form onSubmit={curriculumForm.handleSubmit((value) => addCurriculumUnit.mutate(value))} className="h-fit rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold">Add syllabus unit</h2>
          <div className="mt-4 space-y-3">
            <SelectField label="Academic year" name="academic_year_id" register={curriculumForm.register} options={yearsQuery.data ?? []} />
            <SelectField label="Class" name="class_id" register={curriculumForm.register} options={classesQuery.data ?? []} />
            <SelectField label="Subject" name="subject_id" register={curriculumForm.register} options={subjectsQuery.data ?? []} />
            <Field label="Unit / chapter"><input {...curriculumForm.register('title')} className="form-input" required /></Field>
            <Field label="Learning content"><textarea {...curriculumForm.register('description')} className="form-input min-h-20" /></Field>
          </div>
          <Submit pending={addCurriculumUnit.isPending} text="Save syllabus unit" />
        </form>}
        {canManageAssignments && <form onSubmit={lessonForm.handleSubmit((value) => addLessonPlan.mutate(value))} className="h-fit rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold">Schedule lesson</h2>
          <div className="mt-4 space-y-3">
            <SelectField label="Academic year" name="academic_year_id" register={lessonForm.register} options={yearsQuery.data ?? []} />
            <SelectField label="Class" name="class_id" register={lessonForm.register} options={classesQuery.data ?? []} />
            <SelectField label="Subject" name="subject_id" register={lessonForm.register} options={subjectsQuery.data ?? []} />
            <label className="block text-sm font-medium">Section<select {...lessonForm.register('section_id')} className="form-input"><option value="">All sections</option>{sectionsQuery.data?.filter((item) => item.class_id === lessonClassId).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            <Field label="Lesson title"><input {...lessonForm.register('title')} className="form-input" required /></Field>
            <Field label="Learning objectives"><textarea {...lessonForm.register('learning_objectives')} className="form-input min-h-16" /></Field>
            <Field label="Planned date"><input {...lessonForm.register('planned_date')} type="date" className="form-input" required /></Field>
          </div>
          <Submit pending={addLessonPlan.isPending} text="Schedule lesson" />
        </form>}
        {canManageAssignments && <form onSubmit={assignmentForm.handleSubmit((value) => addAssignment.mutate(value))} className="h-fit rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold">Publish assignment</h2>
          <div className="mt-4 space-y-3">
            <Field label="Assignment title"><input {...assignmentForm.register('title')} className="form-input" required /></Field>
            <Field label="Instructions"><textarea {...assignmentForm.register('instructions')} className="form-input min-h-20" /></Field>
            <SelectField label="Class" name="class_id" register={assignmentForm.register} options={classesQuery.data ?? []} />
            <SelectField label="Subject" name="subject_id" register={assignmentForm.register} options={subjectsQuery.data ?? []} />
            <label className="block text-sm font-medium">Section<select {...assignmentForm.register('section_id')} className="form-input"><option value="">All sections</option>{sectionsQuery.data?.filter((item) => item.class_id === assignmentClassId).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            <Field label="Due date"><input {...assignmentForm.register('due_at')} type="datetime-local" className="form-input" /></Field>
          </div>
          <Submit pending={addAssignment.isPending} text="Publish assignment" />
        </form>}
      </div>

      <div className="mt-6 grid gap-5 xl:grid-cols-3">
        {canManageCurriculum && <Records title="Syllabus coverage" empty="No syllabus units yet.">{unitsQuery.data?.map((unit) => <Record key={unit.id} title={unit.title} details={`${className(unit.class_id)} · ${subjectName(unit.subject_id)}`} />)}</Records>}
        <Records title="Lesson plan progress" empty="No lessons scheduled yet.">{lessonsQuery.data?.map((lesson) => <Record key={lesson.id} title={lesson.title} details={`${className(lesson.class_id)} · ${subjectName(lesson.subject_id)} · ${lesson.planned_date}`} action={<button onClick={() => markLessonComplete.mutate({ id: lesson.id, completed: Boolean(lesson.completed_at) })} className={`flex items-center gap-1 rounded px-2 py-1 text-xs ${lesson.completed_at ? 'bg-emerald-50 text-emerald-700' : 'border border-slate-200'}`}><Check size={13} />{lesson.completed_at ? 'Completed' : 'Mark complete'}</button>} />)}</Records>
        <Records title="Assignments" empty="No assignments published yet.">{assignmentsQuery.data?.map((assignment) => <Record key={assignment.id} title={assignment.title} details={`${className(assignment.class_id)} · ${subjectName(assignment.subject_id)} · ${assignment.due_at ? new Date(assignment.due_at).toLocaleString() : 'No due date'}`} />)}</Records>
      </div>
      {[yearsQuery, classesQuery, subjectsQuery, sectionsQuery, unitsQuery, lessonsQuery, assignmentsQuery].find((query) => query.error) && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-4 text-sm text-red-700">{[yearsQuery, classesQuery, subjectsQuery, sectionsQuery, unitsQuery, lessonsQuery, assignmentsQuery].find((query) => query.error)?.error?.message}</p>}
    </div>
  )
}

function SelectField<T extends FieldValues>({ label, name, register, options }: { label: string; name: Path<T>; register: UseFormRegister<T>; options: Option[] }) {
  return <label className="block text-sm font-medium">{label}<select {...register(name)} className="form-input" required><option value="">Select</option>{options.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
}
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="block text-sm font-medium">{label}{children}</label> }
function Submit({ pending, text }: { pending: boolean; text: string }) { return <button disabled={pending} className="mt-5 flex items-center gap-2 rounded-lg bg-[#123b68] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><Plus size={15} />{pending ? 'Saving…' : text}</button> }
function Records({ title, empty, children }: { title: string; empty: string; children: React.ReactNode }) { const isEmpty = children == null || (Array.isArray(children) && children.length === 0); return <section className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">{title}</h2><div className="mt-3 divide-y">{isEmpty ? <p className="py-4 text-sm text-slate-500">{empty}</p> : children}</div></section> }
function Record({ title, details, action }: { title: string; details: string; action?: React.ReactNode }) { return <div className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="truncate text-sm font-medium">{title}</p><p className="mt-1 text-xs text-slate-500">{details}</p></div>{action}</div> }
function Notice({ text }: { text: string }) { return <p className="mt-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-800">{text}</p> }
