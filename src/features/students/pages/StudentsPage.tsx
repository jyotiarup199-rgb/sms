import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Search, Users, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { isSupabaseConfigured, supabase } from '../../../lib/supabase'

const studentFormSchema = z.object({
  studentId: z.string().trim().min(1, 'Student ID is required').max(50),
  admissionNumber: z.string().trim().min(1, 'Admission number is required').max(50),
  firstName: z.string().trim().min(1, 'First name is required').max(100),
  lastName: z.string().trim().max(100),
  dateOfBirth: z.union([z.literal(''), z.iso.date()]),
  gender: z.enum(['', 'Female', 'Male', 'Other']),
  admissionDate: z.union([z.literal(''), z.iso.date()]),
})

type StudentFormValues = z.infer<typeof studentFormSchema>
type Student = {
  id: string
  student_id: string
  admission_number: string
  first_name: string
  last_name: string | null
  status: string
}

export function StudentsPage() {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const queryClient = useQueryClient()
  const { register, handleSubmit, reset, formState: { errors } } = useForm<StudentFormValues>({
    resolver: zodResolver(studentFormSchema),
    defaultValues: {
      studentId: '',
      admissionNumber: '',
      firstName: '',
      lastName: '',
      dateOfBirth: '',
      gender: '',
      admissionDate: '',
    },
  })

  const studentsQuery = useQuery({
    queryKey: ['students', search],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      let query = supabase.from('students').select('id,student_id,admission_number,first_name,last_name,status').order('created_at', { ascending: false }).limit(100)
      const safeSearch = search.trim().replace(/[%_,().]/g, '')
      if (safeSearch) {
        query = query.or(`first_name.ilike.%${safeSearch}%,last_name.ilike.%${safeSearch}%,student_id.ilike.%${safeSearch}%,admission_number.ilike.%${safeSearch}%`)
      }
      const { data, error } = await query
      if (error) throw error
      return data as Student[]
    },
  })

  const createStudent = useMutation({
    mutationFn: async (values: StudentFormValues) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.from('students').insert({
        student_id: values.studentId,
        admission_number: values.admissionNumber,
        first_name: values.firstName,
        last_name: values.lastName || null,
        date_of_birth: values.dateOfBirth || null,
        gender: values.gender || null,
        admission_date: values.admissionDate || null,
        status: 'active',
      })
      if (error) throw error
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['students'] })
      toast.success('Student created')
      reset()
      setOpen(false)
    },
    onError: (error) => toast.error(error.message),
  })

  function closeForm() {
    setOpen(false)
    reset()
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-bold">Students</h1><p className="mt-1 text-sm text-slate-500">Manage admissions and student records</p></div>
        <button onClick={() => setOpen(true)} disabled={!isSupabaseConfigured} className="flex items-center gap-2 rounded-lg bg-[#123b68] px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"><Plus size={17} /> Add student</button>
      </div>
      <div className="mt-6 rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap gap-3 border-b border-slate-200 p-4">
          <div className="flex min-w-64 items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-400"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} className="w-full text-slate-900 outline-none" placeholder="Search students" /></div>
        </div>
        {!isSupabaseConfigured ? (
          <EmptyStudents title="Database connection required" description="Configure Supabase before managing student records." />
        ) : studentsQuery.isLoading ? (
          <div className="grid min-h-72 place-items-center text-sm text-slate-500">Loading students...</div>
        ) : studentsQuery.error ? (
          <div role="alert" className="grid min-h-72 place-items-center p-8 text-center"><p className="max-w-lg text-sm text-red-600">Unable to load students: {studentsQuery.error.message}</p></div>
        ) : studentsQuery.data?.length === 0 ? (
          <EmptyStudents title="No student records" description="Add the first student to begin." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-500"><tr><th className="px-5 py-3 font-medium">Student</th><th className="px-5 py-3 font-medium">Student ID</th><th className="px-5 py-3 font-medium">Admission no.</th><th className="px-5 py-3 font-medium">Status</th></tr></thead>
              <tbody>{studentsQuery.data?.map((student) => <tr key={student.id} className="border-t border-slate-100"><td className="px-5 py-4 font-medium">{student.first_name} {student.last_name}</td><td className="px-5 py-4">{student.student_id}</td><td className="px-5 py-4">{student.admission_number}</td><td className="px-5 py-4"><span className="rounded-full bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700">{student.status}</span></td></tr>)}</tbody>
            </table>
          </div>
        )}
      </div>
      {open && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/40 p-4">
          <form onSubmit={handleSubmit((values) => createStudent.mutate(values))} className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between"><h2 className="text-xl font-bold">Add student</h2><button type="button" onClick={closeForm} aria-label="Close"><X size={20} /></button></div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Field label="Student ID" error={errors.studentId?.message}><input {...register('studentId')} className="form-input" /></Field>
              <Field label="Admission number" error={errors.admissionNumber?.message}><input {...register('admissionNumber')} className="form-input" /></Field>
              <Field label="First name" error={errors.firstName?.message}><input {...register('firstName')} className="form-input" /></Field>
              <Field label="Last name" error={errors.lastName?.message}><input {...register('lastName')} className="form-input" /></Field>
              <Field label="Date of birth" error={errors.dateOfBirth?.message}><input {...register('dateOfBirth')} type="date" className="form-input" /></Field>
              <Field label="Gender" error={errors.gender?.message}><select {...register('gender')} className="form-input"><option value="">Select</option><option>Female</option><option>Male</option><option>Other</option></select></Field>
              <Field label="Admission date" error={errors.admissionDate?.message}><input {...register('admissionDate')} type="date" className="form-input" /></Field>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={closeForm} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium">Cancel</button>
              <button disabled={createStudent.isPending} className="rounded-lg bg-[#123b68] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{createStudent.isPending ? 'Saving...' : 'Create student'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return <label className="text-sm font-medium">{label}{children}{error && <span className="mt-1 block text-xs font-normal text-red-600">{error}</span>}</label>
}

function EmptyStudents({ title, description }: { title: string; description: string }) {
  return <div className="grid min-h-72 place-items-center p-8 text-center"><div><span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-slate-400"><Users /></span><p className="mt-4 font-semibold">{title}</p><p className="mt-1 text-sm text-slate-500">{description}</p></div></div>
}
