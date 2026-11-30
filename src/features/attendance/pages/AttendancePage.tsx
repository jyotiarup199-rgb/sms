import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ClipboardCheck, Save } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { isSupabaseConfigured, supabase } from '../../../lib/supabase'
import { useAuth } from '../../../app/providers/auth-context'

type ClassRow = { id: string; name: string }
type Section = { id: string; class_id: string; name: string }
type Student = { id: string; student_id: string; first_name: string; last_name: string | null; section_id: string | null }
type AttendanceRow = { id: string; student_id: string; status: AttendanceStatus; remarks: string | null }
type AttendanceCorrection = { id: string; attendance_id: string; previous_status: AttendanceStatus; new_status: AttendanceStatus; corrected_by: string | null; created_at: string }
type AttendanceStatus = 'present' | 'absent' | 'late' | 'half_day' | 'excused' | 'leave'
const statuses: AttendanceStatus[] = ['present', 'absent', 'late', 'half_day', 'excused', 'leave']
const statusNames: Record<AttendanceStatus, string> = { present: 'Present', absent: 'Absent', late: 'Late', half_day: 'Half-day', excused: 'Excused', leave: 'Leave' }

export function AttendancePage() {
  const [classId, setClassId] = useState('')
  const [sectionId, setSectionId] = useState('')
  const [date, setDate] = useState(() => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()))
  const [draft, setDraft] = useState<Record<string, AttendanceStatus>>({})
  const { user } = useAuth()
  const queryClient = useQueryClient()

  const classesQuery = useQuery({
    queryKey: ['attendance-classes'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('classes').select('id,name').eq('active', true).order('level')
      if (error) throw error
      return data as ClassRow[]
    },
  })
  const sectionsQuery = useQuery({
    queryKey: ['attendance-sections', classId],
    enabled: isSupabaseConfigured && Boolean(classId),
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('sections').select('id,class_id,name').eq('class_id', classId).order('name')
      if (error) throw error
      return data as Section[]
    },
  })
  const studentsQuery = useQuery({
    queryKey: ['attendance-students', classId, sectionId],
    enabled: isSupabaseConfigured && Boolean(classId),
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      let request = supabase.from('students').select('id,student_id,first_name,last_name,section_id').eq('class_id', classId).eq('status', 'active').order('first_name').limit(500)
      if (sectionId) request = request.eq('section_id', sectionId)
      const { data, error } = await request
      if (error) throw error
      return data as Student[]
    },
  })
  const attendanceQuery = useQuery({
    queryKey: ['attendance-records', classId, sectionId, date],
    enabled: isSupabaseConfigured && Boolean(classId),
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      let request = supabase.from('student_attendance').select('id,student_id,status,remarks').eq('attendance_date', date).eq('session', 'full_day').eq('class_id', classId)
      if (sectionId) request = request.eq('section_id', sectionId)
      const { data, error } = await request
      if (error) throw error
      return data as AttendanceRow[]
    },
  })
  const correctionsQuery = useQuery({
    queryKey: ['attendance-corrections', classId],
    enabled: isSupabaseConfigured && Boolean(classId),
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('attendance_corrections')
        .select('id,attendance_id,previous_status,new_status,corrected_by,created_at')
        .order('created_at', { ascending: false }).limit(300)
      if (error) throw error
      return data as AttendanceCorrection[]
    },
  })

  const saveAttendance = useMutation({
    mutationFn: async () => {
      if (!supabase || !user) throw new Error('Your authenticated account is required')
      const students = studentsQuery.data ?? []
      if (!students.length) throw new Error('Select a class and section with active students first')
      const existing = new Map((attendanceQuery.data ?? []).map((row) => [row.student_id, row]))
      const rows = students.map((student) => ({
        student_id: student.id,
        class_id: classId,
        section_id: student.section_id,
        attendance_date: date,
        session: 'full_day',
        status: draft[student.id] ?? existing.get(student.id)?.status ?? 'present',
        remarks: existing.get(student.id)?.remarks ?? null,
        marked_by: user.id,
      }))
      const { error } = await supabase.from('student_attendance').upsert(rows, {
        onConflict: 'student_id,attendance_date,session',
      })
      if (error) throw error
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['attendance-records'] })
      setDraft({})
      toast.success('Attendance saved')
    },
    onError: (error) => toast.error(error.message),
  })

  const existing = new Map((attendanceQuery.data ?? []).map((row) => [row.student_id, row]))
  const displayedStatus = (studentId: string): AttendanceStatus => draft[studentId] ?? existing.get(studentId)?.status ?? 'present'
  const statusCounts = statuses.reduce((counts, status) => {
    counts[status] = (studentsQuery.data ?? []).filter((student) => displayedStatus(student.id) === status).length
    return counts
  }, {} as Record<AttendanceStatus, number>)
  const currentAttendanceIds = new Set((attendanceQuery.data ?? []).map((row) => row.id))
  const currentCorrections = (correctionsQuery.data ?? []).filter((row) => currentAttendanceIds.has(row.attendance_id))

  return (
    <div>
      <header><h1 className="text-2xl font-bold">Student attendance</h1><p className="mt-1 text-sm text-slate-500">Mark and correct daily attendance; changes are recorded in correction history.</p></header>
      <section className="mt-6 flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <label className="text-sm font-medium">Date<input type="date" value={date} onChange={(event) => { setDate(event.target.value); setDraft({}) }} className="form-input" /></label>
        <label className="text-sm font-medium">Class<select value={classId} onChange={(event) => { setClassId(event.target.value); setSectionId(''); setDraft({}) }} className="form-input min-w-48"><option value="">Select class</option>{classesQuery.data?.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
        <label className="text-sm font-medium">Section<select value={sectionId} onChange={(event) => { setSectionId(event.target.value); setDraft({}) }} className="form-input min-w-40"><option value="">All sections</option>{sectionsQuery.data?.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
        <div className="ml-auto flex items-center gap-3"><span className="text-sm text-slate-500">Present: {statusCounts.present}/{studentsQuery.data?.length ?? 0}</span><button disabled={!studentsQuery.data?.length || saveAttendance.isPending || attendanceQuery.isLoading} onClick={() => saveAttendance.mutate()} className="flex items-center gap-2 rounded-lg bg-[#123b68] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"><Save size={16} />{saveAttendance.isPending ? 'Saving…' : 'Save attendance'}</button></div>
      </section>
      {classId && <section className="mt-4 flex flex-wrap gap-2">{statuses.map((status) => <span key={status} className="rounded-full bg-white px-3 py-1.5 text-xs text-slate-600 ring-1 ring-slate-200">{statusNames[status]}: {statusCounts[status]}</span>)}</section>}
      <section className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white">
        {!isSupabaseConfigured ? <Empty text="Connect Supabase to mark attendance." /> : !classId ? <Empty text="Choose a class to load its students." /> : studentsQuery.isLoading || attendanceQuery.isLoading ? <Empty text="Loading students and attendance…" /> : studentsQuery.isError ? <ErrorPanel message={studentsQuery.error.message} /> : attendanceQuery.isError ? <ErrorPanel message={attendanceQuery.error.message} /> : !studentsQuery.data?.length ? <Empty text="No active students are assigned to this selection." /> : (
          <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-slate-500"><tr><th className="px-5 py-3">Student</th><th className="px-5 py-3">Student ID</th><th className="px-5 py-3">Status</th></tr></thead><tbody>
            {studentsQuery.data.map((student) => <tr key={student.id} className="border-t border-slate-100"><td className="px-5 py-3 font-medium">{student.first_name} {student.last_name}</td><td className="px-5 py-3">{student.student_id}</td><td className="px-5 py-3"><select aria-label={`Attendance status for ${student.first_name}`} value={displayedStatus(student.id)} onChange={(event) => setDraft((current) => ({ ...current, [student.id]: event.target.value as AttendanceStatus }))} className="rounded-lg border border-slate-200 px-3 py-2">{statuses.map((status) => <option key={status} value={status}>{statusNames[status]}</option>)}</select>{existing.has(student.id) && <span className="ml-2 text-xs text-slate-400">Recorded</span>}</td></tr>)}
          </tbody></table></div>
        )}
      </section>
      {classId && <section className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white"><h2 className="p-5 font-bold">Correction history · selected date</h2>{correctionsQuery.error ? <ErrorPanel message={correctionsQuery.error.message} /> : !currentCorrections.length ? <Empty text="No attendance corrections recorded for this date." /> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-slate-500"><tr><th className="px-5 py-3">Student</th><th className="px-5 py-3">Change</th><th className="px-5 py-3">Corrected</th></tr></thead><tbody>{currentCorrections.map((correction) => { const student = studentsQuery.data?.find((row) => existing.get(row.id)?.id === correction.attendance_id); return <tr key={correction.id} className="border-t border-slate-100"><td className="px-5 py-3">{student ? `${student.first_name} ${student.last_name ?? ''}` : 'Student record'}</td><td className="px-5 py-3">{statusNames[correction.previous_status]} → {statusNames[correction.new_status]}</td><td className="px-5 py-3">{new Date(correction.created_at).toLocaleString()}</td></tr> })}</tbody></table></div>}</section>}
    </div>
  )
}

function Empty({ text }: { text: string }) { return <div className="grid min-h-56 place-items-center p-8 text-center text-sm text-slate-500"><div><ClipboardCheck className="mx-auto mb-2 text-slate-400" />{text}</div></div> }
function ErrorPanel({ message }: { message: string }) { return <div role="alert" className="grid min-h-56 place-items-center p-8 text-center text-sm text-red-700">{message}</div> }
