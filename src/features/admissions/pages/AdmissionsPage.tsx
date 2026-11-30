import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query'
import { Plus, Search, UserRoundPlus, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { isSupabaseConfigured, supabase } from '../../../lib/supabase'

const stages = [
  'new',
  'contacted',
  'application_submitted',
  'documents_pending',
  'under_review',
  'approved',
  'rejected',
  'admitted',
] as const

const enquirySchema = z.object({
  student_name: z.string().trim().min(1, 'Student name is required').max(150),
  guardian_name: z.string().trim().max(150),
  phone: z.string().trim().max(30),
  email: z.union([z.literal(''), z.email('Enter a valid email address')]),
  class_applied: z.string().trim().max(50),
  source: z.string().trim().max(100),
  notes: z.string().trim().max(2000),
})

type EnquiryForm = z.infer<typeof enquirySchema>
type Enquiry = EnquiryForm & {
  id: string
  status: typeof stages[number]
  created_at: string
}

type Application = {
  id: string
  student_name: string
  status: string
  documents_verified: boolean
  created_at: string
  class_id: string | null
}

type ViewTab = 'enquiries' | 'applications'

const stageLabels: Record<typeof stages[number], string> = {
  new: 'New enquiry',
  contacted: 'Contacted',
  application_submitted: 'Application submitted',
  documents_pending: 'Documents pending',
  under_review: 'Under review',
  approved: 'Approved',
  rejected: 'Rejected',
  admitted: 'Admitted',
}

export function AdmissionsPage() {
  const [tab, setTab] = useState<ViewTab>('enquiries')
  const [search, setSearch] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const queryClient = useQueryClient()
  const { register, handleSubmit, reset, formState: { errors } } = useForm<EnquiryForm>({
    resolver: zodResolver(enquirySchema),
    defaultValues: {
      student_name: '',
      guardian_name: '',
      phone: '',
      email: '',
      class_applied: '',
      source: 'Admin entry',
      notes: '',
    },
  })

  const enquiriesQuery = useQuery({
    queryKey: ['admission-enquiries', search],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      let request = supabase.from('admission_enquiries')
        .select('id,student_name,guardian_name,phone,email,class_applied,source,notes,status,created_at')
        .order('created_at', { ascending: false })
        .limit(100)
      const filter = search.trim().replace(/[%_,().]/g, '')
      if (filter) {
        request = request.or(`student_name.ilike.%${filter}%,guardian_name.ilike.%${filter}%,phone.ilike.%${filter}%`)
      }
      const { data, error } = await request
      if (error) throw error
      return data as Enquiry[]
    },
  })

  const applicationsQuery = useQuery({
    queryKey: ['admission-applications'],
    enabled: isSupabaseConfigured && tab === 'applications',
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('admission_applications')
        .select('id,student_name,status,documents_verified,created_at,class_id')
        .order('created_at', { ascending: false })
        .limit(100)
      if (error) throw error
      return data as Application[]
    },
  })

  const createEnquiry = useMutation({
    mutationFn: async (values: EnquiryForm) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data: userData, error: userError } = await supabase.auth.getUser()
      if (userError) throw userError
      if (!userData.user) throw new Error('Sign in before creating an enquiry')
      const { error } = await supabase.from('admission_enquiries').insert({
        ...values,
        guardian_name: values.guardian_name || null,
        phone: values.phone || null,
        email: values.email || null,
        class_applied: values.class_applied || null,
        source: values.source || null,
        notes: values.notes || null,
        created_by: userData.user.id,
      })
      if (error) throw error
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admission-enquiries'] })
      toast.success('Admission enquiry created')
      reset()
      setCreateOpen(false)
    },
    onError: (error) => toast.error(error.message),
  })

  const updateStage = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: typeof stages[number] }) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.rpc('update_admission_enquiry_status', {
        p_enquiry_id: id,
        p_status: status,
      })
      if (error) throw error
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admission-enquiries'] })
      toast.success('Admission stage updated')
    },
    onError: (error) => toast.error(error.message),
  })

  const createApplication = useMutation({
    mutationFn: async (enquiry: Enquiry) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.rpc('create_admission_application_from_enquiry', {
        p_enquiry_id: enquiry.id,
      })
      if (error) throw error
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admission-enquiries'] }),
        queryClient.invalidateQueries({ queryKey: ['admission-applications'] }),
      ])
      toast.success('Application created from enquiry')
    },
    onError: (error) => toast.error(error.message),
  })

  const applicationCountsQuery = useQuery({
    queryKey: ['admission-application-count'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { count, error } = await supabase.from('admission_applications').select('id', { count: 'exact', head: true })
      if (error) throw error
      return count ?? 0
    },
  })

  const enquiryCount = enquiriesQuery.data?.length ?? 0
  const applicationCount = applicationCountsQuery.data ?? 0

  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-950">Admissions</h1>
          <p className="mt-1 text-sm text-slate-500">Track enquiries and applications from first contact to enrolment.</p>
        </div>
        <button disabled={!isSupabaseConfigured} onClick={() => setCreateOpen(true)} className="flex items-center gap-2 rounded-lg bg-[#123b68] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
          <Plus size={17} /> New enquiry
        </button>
      </header>

      <section className="mt-6 grid gap-4 sm:grid-cols-3">
        <SummaryCard label="Enquiries" value={enquiriesQuery.isLoading ? '…' : String(enquiryCount)} />
        <SummaryCard label="Applications" value={applicationCountsQuery.isLoading ? '…' : String(applicationCount)} />
        <SummaryCard label="Pending review" value={enquiriesQuery.isLoading ? '…' : String((enquiriesQuery.data ?? []).filter((item) => ['documents_pending', 'under_review'].includes(item.status)).length)} />
      </section>

      <section className="mt-6 rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
          <div className="flex gap-2">
            <TabButton active={tab === 'enquiries'} onClick={() => setTab('enquiries')}>Enquiries</TabButton>
            <TabButton active={tab === 'applications'} onClick={() => setTab('applications')}>Applications</TabButton>
          </div>
          {tab === 'enquiries' && <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-400"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search applicants" className="w-full outline-none sm:w-56" /></div>}
        </div>

        {!isSupabaseConfigured ? <EmptyState text="Connect Supabase to manage admissions." /> : tab === 'enquiries' ? (
          <EnquiriesTable
            query={enquiriesQuery}
            onStageChange={(id, status) => updateStage.mutate({ id, status })}
            onCreateApplication={(enquiry) => createApplication.mutate(enquiry)}
            busyId={updateStage.isPending || createApplication.isPending}
          />
        ) : <ApplicationsTable query={applicationsQuery} />}
      </section>

      {createOpen && (
        <div className="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-slate-950/40 p-4">
          <form onSubmit={handleSubmit((values) => createEnquiry.mutate(values))} className="my-auto w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between"><div><h2 className="text-xl font-bold">New admission enquiry</h2><p className="mt-1 text-sm text-slate-500">Record a prospective student's first contact.</p></div><button type="button" onClick={() => { setCreateOpen(false); reset() }} aria-label="Close"><X size={20} /></button></div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <FormField label="Student name" error={errors.student_name?.message}><input {...register('student_name')} className="form-input" required /></FormField>
              <FormField label="Parent / guardian" error={errors.guardian_name?.message}><input {...register('guardian_name')} className="form-input" /></FormField>
              <FormField label="Phone" error={errors.phone?.message}><input {...register('phone')} type="tel" className="form-input" /></FormField>
              <FormField label="Email" error={errors.email?.message}><input {...register('email')} type="email" className="form-input" /></FormField>
              <FormField label="Class applied for" error={errors.class_applied?.message}><input {...register('class_applied')} className="form-input" placeholder="e.g. Class 4" /></FormField>
              <FormField label="Enquiry source" error={errors.source?.message}><select {...register('source')} className="form-input"><option>Admin entry</option><option>Website</option><option>Phone</option><option>Walk-in</option><option>Referral</option><option>Other</option></select></FormField>
              <FormField label="Notes" error={errors.notes?.message}><textarea {...register('notes')} rows={3} className="form-input sm:col-span-2" /></FormField>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => { setCreateOpen(false); reset() }} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium">Cancel</button>
              <button disabled={createEnquiry.isPending} className="rounded-lg bg-[#123b68] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{createEnquiry.isPending ? 'Saving…' : 'Create enquiry'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

function EnquiriesTable({
  query,
  onStageChange,
  onCreateApplication,
  busyId,
}: {
  query: UseQueryResult<Enquiry[], Error>
  onStageChange: (id: string, status: typeof stages[number]) => void
  onCreateApplication: (enquiry: Enquiry) => void
  busyId: boolean
}) {
  if (query.isLoading) return <LoadingState />
  if (query.isError) return <ErrorState message={query.error.message} />
  if (!query.data?.length) return <EmptyState text="No enquiries found. Add an enquiry to start your admissions pipeline." />

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50 text-slate-500"><tr><th className="px-5 py-3 font-medium">Student / Guardian</th><th className="px-5 py-3 font-medium">Contact</th><th className="px-5 py-3 font-medium">Class</th><th className="px-5 py-3 font-medium">Stage</th><th className="px-5 py-3 font-medium">Received</th><th className="px-5 py-3 font-medium">Actions</th></tr></thead>
        <tbody>
          {query.data.map((enquiry) => (
            <tr key={enquiry.id} className="border-t border-slate-100">
              <td className="px-5 py-4"><p className="font-semibold">{enquiry.student_name}</p><p className="mt-1 text-xs text-slate-500">{enquiry.guardian_name || 'Guardian not provided'}</p></td>
              <td className="px-5 py-4"><p>{enquiry.phone || '—'}</p><p className="mt-1 text-xs text-slate-500">{enquiry.email || '—'}</p></td>
              <td className="px-5 py-4">{enquiry.class_applied || '—'}</td>
              <td className="px-5 py-4"><select aria-label={`Stage for ${enquiry.student_name}`} value={enquiry.status} disabled={busyId} onChange={(event) => onStageChange(enquiry.id, event.target.value as typeof stages[number])} className="max-w-44 rounded-lg border border-slate-200 px-2 py-1.5 text-xs"><option value={enquiry.status}>{stageLabels[enquiry.status]}</option>{stages.filter((stage) => stage !== enquiry.status).map((stage) => <option key={stage} value={stage}>{stageLabels[stage]}</option>)}</select></td>
              <td className="px-5 py-4 text-slate-500">{new Date(enquiry.created_at).toLocaleDateString()}</td>
              <td className="px-5 py-4">{!['application_submitted','documents_pending','under_review','approved','rejected','admitted'].includes(enquiry.status) && <button onClick={() => onCreateApplication(enquiry)} disabled={busyId} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50 disabled:opacity-50"><UserRoundPlus size={14} /> Create application</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function ApplicationsTable({ query }: { query: UseQueryResult<Application[], Error> }) {
  if (query.isLoading) return <LoadingState />
  if (query.isError) return <ErrorState message={query.error.message} />
  if (!query.data?.length) return <EmptyState text="No applications yet. Create one from an enquiry." />
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50 text-slate-500"><tr><th className="px-5 py-3 font-medium">Applicant</th><th className="px-5 py-3 font-medium">Stage</th><th className="px-5 py-3 font-medium">Documents</th><th className="px-5 py-3 font-medium">Received</th></tr></thead>
        <tbody>{query.data.map((application) => <tr key={application.id} className="border-t border-slate-100"><td className="px-5 py-4 font-semibold">{application.student_name}</td><td className="px-5 py-4"><span className="rounded-full bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700">{stageLabels[application.status as typeof stages[number]] ?? application.status}</span></td><td className="px-5 py-4">{application.documents_verified ? 'Verified' : 'Pending verification'}</td><td className="px-5 py-4 text-slate-500">{new Date(application.created_at).toLocaleDateString()}</td></tr>)}</tbody>
      </table>
    </div>
  )
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return <article className="rounded-xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-2xl font-bold">{value}</p></article>
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return <button onClick={onClick} className={`rounded-lg px-3 py-2 text-sm font-medium ${active ? 'bg-[#123b68] text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{children}</button>
}

function FormField({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return <label className="text-sm font-medium">{label}{children}{error && <span className="mt-1 block text-xs font-normal text-red-600">{error}</span>}</label>
}

function LoadingState() {
  return <div className="grid min-h-64 place-items-center text-sm text-slate-500">Loading admission records…</div>
}

function ErrorState({ message }: { message: string }) {
  return <div role="alert" className="grid min-h-64 place-items-center p-8 text-center text-sm text-red-700">Unable to load admissions: {message}</div>
}

function EmptyState({ text }: { text: string }) {
  return <div className="grid min-h-64 place-items-center p-8 text-center text-sm text-slate-500">{text}</div>
}
