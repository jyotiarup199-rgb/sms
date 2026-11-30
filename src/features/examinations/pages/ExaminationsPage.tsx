import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ClipboardList, Plus, Printer, Save } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { isSupabaseConfigured, supabase } from '../../../lib/supabase'
import { useAuth } from '../../../app/providers/auth-context'
import { printTableDocument } from '../../../lib/print-document'

const examSchema = z.object({
  name: z.string().trim().min(1).max(100),
  category: z.string().trim().min(1).max(50),
  start_date: z.union([z.literal(''), z.iso.date()]),
  end_date: z.union([z.literal(''), z.iso.date()]),
})
const scheduleSchema = z.object({
  class_id: z.uuid(),
  subject_id: z.uuid(),
  exam_date: z.iso.date(),
  maximum_marks: z.coerce.number().positive(),
  passing_marks: z.coerce.number().nonnegative(),
}).refine((value) => value.passing_marks <= value.maximum_marks, { path: ['passing_marks'], message: 'Passing marks cannot exceed maximum marks' })
const gradingSchemeSchema = z.object({ name: z.string().trim().min(1).max(100) })
const gradeScaleSchema = z.object({
  grade: z.string().trim().min(1).max(10),
  minimum_percentage: z.coerce.number().min(0).max(100),
  maximum_percentage: z.coerce.number().min(0).max(100),
  grade_point: z.preprocess((value) => value === '' || value === undefined ? undefined : value, z.coerce.number().min(0).max(10).optional()),
}).refine((value) => value.minimum_percentage <= value.maximum_percentage, { path: ['maximum_percentage'], message: 'Maximum must not be below minimum' })
type Exam = { id: string; name: string; category: string; start_date: string | null; end_date: string | null; status: string }
type ExamSchedule = { id: string; examination_id: string; class_id: string; subject_id: string; exam_date: string; maximum_marks: number; passing_marks: number }
type ClassRow = { id: string; name: string }
type Subject = { id: string; name: string }
type StudentOption = { id: string; student_code: string; display_name: string; class_id: string; class_name: string | null; section_id: string | null; section_name: string | null }
type Mark = { student_id: string; obtained_marks: number | null; status: 'present' | 'absent' | 'exempt' }
type PublishedResult = { student_id: string; total_marks: number; percentage: number; grade: string | null; pass_status: boolean | null; published_at: string }
type ReportMark = { schedule_id: string; student_id: string; obtained_marks: number | null; status: Mark['status'] }
type GradingScheme = { id: string; name: string; active: boolean }
type GradeScale = { id: string; scheme_id: string; grade: string; minimum_percentage: number; maximum_percentage: number; grade_point: number | null }

export function ExaminationsPage() {
  const [selectedExam, setSelectedExam] = useState('')
  const [selectedSchedule, setSelectedSchedule] = useState('')
  const [markDraft, setMarkDraft] = useState<Record<string, { obtained_marks: string; status: Mark['status'] }>>({})
  const queryClient = useQueryClient()
  const { permissions, roles } = useAuth()
  const canPublish = permissions.includes('results.publish') || roles.includes('Super Admin')
  const examForm = useForm({ resolver: zodResolver(examSchema) })
  const scheduleForm = useForm({ resolver: zodResolver(scheduleSchema) })
  const gradingSchemeForm = useForm({ resolver: zodResolver(gradingSchemeSchema), defaultValues: { name: '' } })
  const gradeScaleForm = useForm({ resolver: zodResolver(gradeScaleSchema), defaultValues: { grade: '', minimum_percentage: 0, maximum_percentage: 0, grade_point: '' } })

  const examsQuery = useQuery({
    queryKey: ['examinations'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('examinations').select('id,name,category,start_date,end_date,status').order('start_date', { ascending: false })
      if (error) throw error
      return data as Exam[]
    },
  })
  const classesQuery = useQuery({
    queryKey: ['examination-classes'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('classes').select('id,name').eq('active', true).order('level')
      if (error) throw error
      return data as ClassRow[]
    },
  })
  const subjectsQuery = useQuery({
    queryKey: ['examination-subjects'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('subjects').select('id,name').eq('active', true).order('name')
      if (error) throw error
      return data as Subject[]
    },
  })
  const schedulesQuery = useQuery({
    queryKey: ['exam-schedules', selectedExam],
    enabled: isSupabaseConfigured && Boolean(selectedExam),
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('exam_schedules').select('id,examination_id,class_id,subject_id,exam_date,maximum_marks,passing_marks').eq('examination_id', selectedExam).order('exam_date')
      if (error) throw error
      return data as ExamSchedule[]
    },
  })
  const selectedScheduleRow = schedulesQuery.data?.find((row) => row.id === selectedSchedule)
  const studentsQuery = useQuery({
    queryKey: ['exam-students', selectedScheduleRow?.class_id],
    enabled: isSupabaseConfigured && Boolean(selectedScheduleRow?.class_id),
    queryFn: async () => {
      if (!supabase || !selectedScheduleRow) throw new Error('Select an exam schedule')
      const { data, error } = await supabase.rpc('list_module_students', { p_module: 'exams' })
      if (error) throw error
      return (data as StudentOption[]).filter((student) => student.class_id === selectedScheduleRow.class_id)
    },
  })
  const marksQuery = useQuery({
    queryKey: ['exam-marks', selectedSchedule],
    enabled: isSupabaseConfigured && Boolean(selectedSchedule),
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('student_marks').select('student_id,obtained_marks,status').eq('schedule_id', selectedSchedule)
      if (error) throw error
      return data as Mark[]
    },
  })
  const publishedResultsQuery = useQuery({
    queryKey: ['published-results', selectedExam],
    enabled: isSupabaseConfigured && Boolean(selectedExam),
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('published_results')
        .select('student_id,total_marks,percentage,grade,pass_status,published_at')
        .eq('examination_id', selectedExam).order('percentage', { ascending: false })
      if (error) throw error
      return data as PublishedResult[]
    },
  })
  const reportScheduleIds = (schedulesQuery.data ?? []).map((schedule) => schedule.id)
  const reportMarksQuery = useQuery({
    queryKey: ['exam-report-marks', selectedExam, reportScheduleIds.join(',')],
    enabled: isSupabaseConfigured && Boolean(selectedExam) && reportScheduleIds.length > 0,
    queryFn: async () => {
      if (!supabase || !reportScheduleIds.length) throw new Error('This exam has no schedules')
      const { data, error } = await supabase.from('student_marks').select('schedule_id,student_id,obtained_marks,status').in('schedule_id', reportScheduleIds)
      if (error) throw error
      return data as ReportMark[]
    },
  })
  const resultStudentsQuery = useQuery({
    queryKey: ['exam-result-students', selectedExam],
    enabled: isSupabaseConfigured && Boolean(selectedExam),
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.rpc('list_module_students', { p_module: 'exams' })
      if (error) throw error
      return data as StudentOption[]
    },
  })
  const gradingSchemesQuery = useQuery({
    queryKey: ['grading-schemes'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('grading_schemes').select('id,name,active').order('name')
      if (error) throw error
      return data as GradingScheme[]
    },
  })
  const [selectedScheme, setSelectedScheme] = useState('')
  const gradeScalesQuery = useQuery({
    queryKey: ['grade-scales', selectedScheme],
    enabled: isSupabaseConfigured && Boolean(selectedScheme),
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('grade_scales').select('id,scheme_id,grade,minimum_percentage,maximum_percentage,grade_point').eq('scheme_id', selectedScheme).order('minimum_percentage', { ascending: false })
      if (error) throw error
      return data as GradeScale[]
    },
  })

  const createExam = useMutation({
    mutationFn: async (value: z.infer<typeof examSchema>) => {
      if (!supabase) throw new Error('Supabase is not configured')
      if (value.start_date && value.end_date && value.end_date < value.start_date) throw new Error('End date must be on or after start date')
      const { data, error } = await supabase.from('examinations').insert({
        ...value,
        start_date: value.start_date || null,
        end_date: value.end_date || null,
      }).select('id').single()
      if (error) throw error
      return data
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['examinations'] }); examForm.reset(); toast.success('Examination created') },
    onError: (error) => toast.error(error.message),
  })
  const createSchedule = useMutation({
    mutationFn: async (value: z.infer<typeof scheduleSchema>) => {
      if (!supabase || !selectedExam) throw new Error('Select an examination')
      if (value.passing_marks > value.maximum_marks) throw new Error('Passing marks cannot exceed maximum marks')
      const { error } = await supabase.from('exam_schedules').insert({ ...value, examination_id: selectedExam })
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['exam-schedules', selectedExam] }); scheduleForm.reset(); toast.success('Exam schedule created') },
    onError: (error) => toast.error(error.message),
  })
  const saveMarks = useMutation({
    mutationFn: async () => {
      if (!supabase || !selectedScheduleRow || !studentsQuery.data?.length) throw new Error('Select a schedule with students')
      const previous = new Map((marksQuery.data ?? []).map((mark) => [mark.student_id, mark]))
      const marks = studentsQuery.data.map((student) => {
        const draft = markDraft[student.id]
        const old = previous.get(student.id)
        const status = draft?.status ?? old?.status ?? 'present'
        const rawMarks = draft?.obtained_marks ?? (old?.obtained_marks == null ? '' : String(old.obtained_marks))
        if (status === 'present' && (rawMarks === '' || Number(rawMarks) < 0 || Number(rawMarks) > selectedScheduleRow.maximum_marks)) {
          throw new Error(`Enter valid marks for ${student.display_name} (0–${selectedScheduleRow.maximum_marks})`)
        }
        return { student_id: student.id, status, obtained_marks: status === 'present' ? rawMarks : null }
      })
      const { data, error } = await supabase.rpc('enter_exam_marks', { p_schedule_id: selectedSchedule, p_marks: marks })
      if (error) throw error
      return data
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['exam-marks', selectedSchedule] }); setMarkDraft({}); toast.success('Marks saved') },
    onError: (error) => toast.error(error.message),
  })
  const publishResults = useMutation({
    mutationFn: async () => {
      if (!supabase || !selectedExam) throw new Error('Select an examination')
      const { data, error } = await supabase.rpc('publish_exam_results', { p_examination_id: selectedExam })
      if (error) throw error
      return data
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['examinations'] }),
        queryClient.invalidateQueries({ queryKey: ['published-results', selectedExam] }),
      ])
      toast.success('Results published')
    },
    onError: (error) => toast.error(error.message),
  })
  const createGradingScheme = useMutation({
    mutationFn: async (value: z.infer<typeof gradingSchemeSchema>) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('grading_schemes').insert({ ...value, active: false }).select('id').single()
      if (error) throw error
      return data
    },
    onSuccess: async (value) => { await queryClient.invalidateQueries({ queryKey: ['grading-schemes'] }); setSelectedScheme(value.id); gradingSchemeForm.reset(); toast.success('Grading scheme created') },
    onError: (error) => toast.error(error.message),
  })
  const createGradeScale = useMutation({
    mutationFn: async (value: z.infer<typeof gradeScaleSchema>) => {
      if (!supabase || !selectedScheme) throw new Error('Select a grading scheme')
      const { error } = await supabase.from('grade_scales').insert({
        ...value, scheme_id: selectedScheme, grade_point: value.grade_point ?? null,
      })
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['grade-scales', selectedScheme] }); gradeScaleForm.reset(); toast.success('Grade range added') },
    onError: (error) => toast.error(error.message),
  })
  const activateGradingScheme = useMutation({
    mutationFn: async (id: string) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.rpc('set_active_grading_scheme', { p_scheme_id: id })
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['grading-schemes'] }); toast.success('Active grading scheme updated') },
    onError: (error) => toast.error(error.message),
  })

  const subjectName = (id: string) => subjectsQuery.data?.find((subject) => subject.id === id)?.name ?? 'Unknown subject'
  const className = (id: string) => classesQuery.data?.find((row) => row.id === id)?.name ?? 'Unknown class'
  const resultStudentById = new Map((resultStudentsQuery.data ?? []).map((student) => [student.id, student]))
  function printReportCard(result: PublishedResult) {
    const student = resultStudentById.get(result.student_id)
    const subjectMarks = (reportMarksQuery.data ?? [])
      .filter((mark) => mark.student_id === result.student_id)
      .map((mark) => {
        const schedule = schedulesQuery.data?.find((row) => row.id === mark.schedule_id)
        return {
          subject: schedule ? subjectName(schedule.subject_id) : 'Subject',
          obtained: mark.status === 'present' ? Number(mark.obtained_marks ?? 0) : '—',
          maximum: schedule?.maximum_marks ?? '—',
          status: mark.status,
        }
      })
    try {
      printTableDocument(`Report card · ${student?.display_name ?? 'Student'}`, [
        { key: 'subject', label: 'Subject / result detail' },
        { key: 'obtained', label: 'Marks / value' },
        { key: 'maximum', label: 'Maximum' },
        { key: 'status', label: 'Status' },
      ], [
        { subject: 'Student', obtained: student?.display_name ?? '—', maximum: '', status: '' },
        { subject: 'Student ID', obtained: student?.student_code ?? '—', maximum: '', status: '' },
        { subject: 'Class', obtained: student?.class_name ?? '—', maximum: '', status: '' },
        { subject: 'Examination', obtained: examsQuery.data?.find((exam) => exam.id === selectedExam)?.name ?? '—', maximum: '', status: '' },
        { subject: 'Total / percentage', obtained: `${result.total_marks} · ${result.percentage}%`, maximum: '', status: '' },
        { subject: 'Grade / result', obtained: result.grade ?? '—', maximum: '', status: result.pass_status ? 'Pass' : 'Fail' },
        ...subjectMarks,
        { subject: 'Teacher remarks', obtained: '', maximum: '', status: '' },
        { subject: 'Principal remarks', obtained: '', maximum: '', status: '' },
      ])
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to print report card')
    }
  }

  return (
    <div>
      <header><h1 className="text-2xl font-bold">Examinations & results</h1><p className="mt-1 text-sm text-slate-500">Configure exam schedules, enter marks, and publish validated results.</p></header>
      {!isSupabaseConfigured && <Empty text="Connect Supabase to manage examinations." />}
      <section className="mt-6 grid gap-5 lg:grid-cols-[.8fr_1.2fr]">
        <form onSubmit={examForm.handleSubmit((value) => createExam.mutate(value))} className="h-fit rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Create examination</h2><div className="mt-4 space-y-3"><Field label="Name"><input {...examForm.register('name')} className="form-input" placeholder="Annual examination" /></Field><Field label="Category"><select {...examForm.register('category')} className="form-input"><option value="">Select category</option><option>Unit Test</option><option>Periodic Test</option><option>Half-yearly</option><option>Annual</option><option>Practical</option></select></Field><Field label="Start date"><input {...examForm.register('start_date')} type="date" className="form-input" /></Field><Field label="End date"><input {...examForm.register('end_date')} type="date" className="form-input" /></Field></div><Submit pending={createExam.isPending} text="Create exam" /></form>
        <div className="rounded-xl border border-slate-200 bg-white"><h2 className="p-5 font-bold">Examinations</h2>{examsQuery.isLoading ? <Empty text="Loading examinations…" /> : examsQuery.error ? <ErrorPanel message={examsQuery.error.message} /> : !examsQuery.data?.length ? <Empty text="No examinations created yet." /> : examsQuery.data.map((exam) => <button key={exam.id} onClick={() => { setSelectedExam(exam.id); setSelectedSchedule(''); setMarkDraft({}) }} className={`flex w-full items-center justify-between gap-3 border-t border-slate-100 p-4 text-left ${selectedExam === exam.id ? 'bg-blue-50' : 'hover:bg-slate-50'}`}><span><span className="block font-semibold">{exam.name}</span><span className="text-xs text-slate-500">{exam.category} · {exam.start_date || 'Dates not set'} – {exam.end_date || '—'}</span></span><span className="rounded-full bg-slate-100 px-2 py-1 text-xs">{exam.status}</span></button>)}</div>
      </section>

      <section className="mt-5 grid gap-5 lg:grid-cols-[.7fr_1.3fr]">
        <form onSubmit={gradingSchemeForm.handleSubmit((value) => createGradingScheme.mutate(value))} className="h-fit rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Grading scheme</h2><p className="mt-1 text-xs text-slate-500">Configure percentage ranges used when results are published.</p><Field label="Scheme name"><input {...gradingSchemeForm.register('name')} className="form-input" placeholder="Standard grading" /></Field><Submit pending={createGradingScheme.isPending} text="Create scheme" /></form>
        <div className="rounded-xl border border-slate-200 bg-white p-5"><div className="flex flex-wrap items-end justify-between gap-3"><label className="block min-w-56 flex-1 text-sm font-medium">Scheme<select value={selectedScheme} onChange={(event) => setSelectedScheme(event.target.value)} className="form-input"><option value="">Select scheme</option>{gradingSchemesQuery.data?.map((scheme) => <option key={scheme.id} value={scheme.id}>{scheme.name}{scheme.active ? ' · active' : ''}</option>)}</select></label>{selectedScheme && !gradingSchemesQuery.data?.find((scheme) => scheme.id === selectedScheme)?.active && <button onClick={() => activateGradingScheme.mutate(selectedScheme)} disabled={activateGradingScheme.isPending} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium">{activateGradingScheme.isPending ? 'Activating…' : 'Set active'}</button>}</div>
          {selectedScheme && <form onSubmit={gradeScaleForm.handleSubmit((value) => createGradeScale.mutate(value))} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5"><Field label="Grade"><input {...gradeScaleForm.register('grade')} className="form-input" placeholder="A+" /></Field><Field label="Min %"><input {...gradeScaleForm.register('minimum_percentage')} type="number" min="0" max="100" step="0.01" className="form-input" /></Field><Field label="Max %"><input {...gradeScaleForm.register('maximum_percentage')} type="number" min="0" max="100" step="0.01" className="form-input" /></Field><Field label="Grade point"><input {...gradeScaleForm.register('grade_point')} type="number" min="0" max="10" step="0.1" className="form-input" /></Field><button disabled={createGradeScale.isPending} className="self-end rounded-lg bg-[#123b68] px-3 py-2 text-sm font-semibold text-white">{createGradeScale.isPending ? 'Saving…' : 'Add range'}</button></form>}
          {selectedScheme && (gradeScalesQuery.error ? <ErrorPanel message={gradeScalesQuery.error.message} /> : <div className="mt-4 divide-y">{gradeScalesQuery.data?.map((scale) => <div key={scale.id} className="flex justify-between py-2 text-sm"><span>{scale.grade} · {scale.minimum_percentage}–{scale.maximum_percentage}%</span><span>{scale.grade_point ?? '—'} points</span></div>)}</div>)}
        </div>
      </section>

      {selectedExam && <section className="mt-5 grid gap-5 xl:grid-cols-[.8fr_1.2fr]">
        <form onSubmit={scheduleForm.handleSubmit((value) => createSchedule.mutate(value))} className="h-fit rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Add exam schedule</h2><div className="mt-4 space-y-3"><Field label="Class"><select {...scheduleForm.register('class_id')} className="form-input"><option value="">Select class</option>{classesQuery.data?.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></Field><Field label="Subject"><select {...scheduleForm.register('subject_id')} className="form-input"><option value="">Select subject</option>{subjectsQuery.data?.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></Field><Field label="Exam date"><input {...scheduleForm.register('exam_date')} type="date" className="form-input" /></Field><Field label="Maximum marks"><input {...scheduleForm.register('maximum_marks')} type="number" min="1" step="0.5" className="form-input" /></Field><Field label="Passing marks"><input {...scheduleForm.register('passing_marks')} type="number" min="0" step="0.5" className="form-input" /></Field></div><Submit pending={createSchedule.isPending} text="Add schedule" /></form>
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white"><div className="flex items-center justify-between p-5"><h2 className="font-bold">Schedules</h2>{canPublish && <button onClick={() => publishResults.mutate()} disabled={publishResults.isPending || !schedulesQuery.data?.length} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{publishResults.isPending ? 'Publishing…' : 'Publish results'}</button>}</div>{schedulesQuery.error ? <ErrorPanel message={schedulesQuery.error.message} /> : schedulesQuery.data?.map((schedule) => <button key={schedule.id} onClick={() => { setSelectedSchedule(schedule.id); setMarkDraft({}) }} className={`flex w-full items-center justify-between border-t border-slate-100 p-4 text-left ${selectedSchedule === schedule.id ? 'bg-blue-50' : 'hover:bg-slate-50'}`}><span className="font-medium">{className(schedule.class_id)} · {subjectName(schedule.subject_id)}</span><span className="text-xs text-slate-500">{schedule.exam_date} · max {schedule.maximum_marks}</span></button>)}{!schedulesQuery.data?.length && <Empty text="Add the first schedule for this exam." />}</div>
          {selectedScheduleRow && <div className="rounded-xl border border-slate-200 bg-white"><div className="flex items-center justify-between p-5"><div><h2 className="font-bold">Marks entry</h2><p className="text-xs text-slate-500">Marks are checked against the schedule maximum.</p></div><button onClick={() => saveMarks.mutate()} disabled={!studentsQuery.data?.length || saveMarks.isPending} className="flex items-center gap-2 rounded-lg bg-[#123b68] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"><Save size={14} />Save marks</button></div>{studentsQuery.isLoading || marksQuery.isLoading ? <Empty text="Loading students and marks…" /> : studentsQuery.error ? <ErrorPanel message={studentsQuery.error.message} /> : !studentsQuery.data?.length ? <Empty text="No active students are in this class." /> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-slate-500"><tr><th className="px-4 py-3">Student</th><th className="px-4 py-3">Marks / status</th></tr></thead><tbody>{studentsQuery.data.map((student) => { const old = marksQuery.data?.find((mark) => mark.student_id === student.id); const draft = markDraft[student.id]; return <tr key={student.id} className="border-t border-slate-100"><td className="px-4 py-3"><p className="font-medium">{student.display_name}</p><p className="text-xs text-slate-500">{student.student_code}</p></td><td className="flex gap-2 px-4 py-3"><select value={draft?.status ?? old?.status ?? 'present'} onChange={(event) => setMarkDraft((current) => ({ ...current, [student.id]: { obtained_marks: draft?.obtained_marks ?? (old?.obtained_marks == null ? '' : String(old.obtained_marks)), status: event.target.value as Mark['status'] } }))} className="rounded border border-slate-200 px-2 py-1"><option value="present">Present</option><option value="absent">Absent</option><option value="exempt">Exempt</option></select>{(draft?.status ?? old?.status ?? 'present') === 'present' && <input type="number" min="0" max={selectedScheduleRow.maximum_marks} step="0.5" value={draft?.obtained_marks ?? (old?.obtained_marks == null ? '' : String(old.obtained_marks))} onChange={(event) => setMarkDraft((current) => ({ ...current, [student.id]: { obtained_marks: event.target.value, status: draft?.status ?? old?.status ?? 'present' } }))} className="w-24 rounded border border-slate-200 px-2 py-1" aria-label={`Marks for ${student.display_name}`} />}</td></tr> })}</tbody></table></div>}</div>}
        </div>
      </section>}
      {selectedExam && <section className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white"><div className="p-5"><h2 className="font-bold">Published results</h2><p className="text-xs text-slate-500">Exam totals are computed from the saved schedule marks.</p></div>{publishedResultsQuery.isLoading ? <Empty text="Loading results…" /> : publishedResultsQuery.error ? <ErrorPanel message={publishedResultsQuery.error.message} /> : !publishedResultsQuery.data?.length ? <Empty text="Results have not been published." /> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-slate-500"><tr><th className="px-4 py-3">Student</th><th className="px-4 py-3">Total</th><th className="px-4 py-3">Percent</th><th className="px-4 py-3">Grade</th><th className="px-4 py-3">Result</th><th className="px-4 py-3">Report card</th></tr></thead><tbody>{publishedResultsQuery.data.map((result) => { const student = resultStudentById.get(result.student_id); return <tr key={result.student_id} className="border-t border-slate-100"><td className="px-4 py-3">{student?.display_name ?? result.student_id}<p className="text-xs text-slate-500">{student?.student_code ?? ''}</p></td><td className="px-4 py-3">{result.total_marks}</td><td className="px-4 py-3">{result.percentage}%</td><td className="px-4 py-3">{result.grade ?? '—'}</td><td className="px-4 py-3">{result.pass_status ? 'Pass' : 'Fail'}</td><td className="px-4 py-3"><button onClick={() => printReportCard(result)} disabled={reportMarksQuery.isLoading} className="flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs disabled:opacity-50"><Printer size={13} />Print / PDF</button></td></tr> })}</tbody></table></div>}{reportMarksQuery.error && <ErrorPanel message={reportMarksQuery.error.message} />}</section>}
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="block text-sm font-medium">{label}{children}</label> }
function Submit({ pending, text }: { pending: boolean; text: string }) { return <button disabled={pending} className="mt-5 flex items-center gap-2 rounded-lg bg-[#123b68] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><Plus size={16} />{pending ? 'Saving…' : text}</button> }
function Empty({ text }: { text: string }) { return <div className="grid min-h-32 place-items-center p-5 text-center text-sm text-slate-500"><div><ClipboardList className="mx-auto mb-2 text-slate-400" />{text}</div></div> }
function ErrorPanel({ message }: { message: string }) { return <p role="alert" className="p-5 text-sm text-red-700">{message}</p> }
