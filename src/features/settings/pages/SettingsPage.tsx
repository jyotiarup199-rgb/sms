import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRight, Building2, CalendarDays, ClipboardList, CreditCard, Bell } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { AccessManagementPanel } from '../components/AccessManagementPanel'
import { isSupabaseConfigured, supabase } from '../../../lib/supabase'

const settingsSchema = z.object({
  school_name: z.string().trim().min(2, 'Enter the school name').max(150),
  address: z.string().trim().max(500),
  phone: z.string().trim().max(40),
  email: z.union([z.literal(''), z.email()]),
  timezone: z.string().trim().min(1).max(100).refine((value) => {
    try {
      new Intl.DateTimeFormat('en', { timeZone: value })
      return true
    } catch {
      return false
    }
  }, 'Enter a valid IANA timezone'),
  currency: z.string().trim().regex(/^[A-Z]{3}$/, 'Use a three-letter currency code'),
  date_format: z.enum(['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD']),
  logo_url: z.union([z.literal(''), z.url()]),
})
type SettingsForm = z.infer<typeof settingsSchema>
type SchoolSettings = SettingsForm & { id: number; updated_at: string }
type AcademicYear = { id: string; name: string; start_date: string; end_date: string; is_active: boolean }

const defaults: SettingsForm = {
  school_name: 'North Valley Academy',
  address: '',
  phone: '',
  email: '',
  timezone: 'Asia/Kolkata',
  currency: 'INR',
  date_format: 'DD/MM/YYYY',
  logo_url: '',
}

const configurationLinks = [
  { title: 'Academic years and structure', description: 'Manage years, classes, sections, and subjects.', to: '/admin/academics', icon: CalendarDays },
  { title: 'Grading and examinations', description: 'Set grading schemes and examination schedules.', to: '/admin/examinations', icon: ClipboardList },
  { title: 'Fee configuration', description: 'Maintain fee categories and class-wise fee structures.', to: '/admin/fees', icon: CreditCard },
  { title: 'Notices and preferences', description: 'Manage school announcements and notification settings.', to: '/admin/notifications', icon: Bell },
]

export function SettingsPage() {
  const queryClient = useQueryClient()
  const form = useForm<SettingsForm>({
    resolver: zodResolver(settingsSchema),
    defaultValues: defaults,
  })

  const settingsQuery = useQuery({
    queryKey: ['school-settings'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('school_settings')
        .select('id,school_name,address,phone,email,timezone,currency,date_format,logo_url,updated_at')
        .eq('id', 1)
        .maybeSingle()
      if (error) throw error
      return data as SchoolSettings | null
    },
  })

  const academicYearQuery = useQuery({
    queryKey: ['settings-active-academic-year'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('academic_years')
        .select('id,name,start_date,end_date,is_active')
        .eq('is_active', true)
        .maybeSingle()
      if (error) throw error
      return data as AcademicYear | null
    },
  })

  useEffect(() => {
    if (!settingsQuery.data) return
    form.reset({
      ...defaults,
      school_name: settingsQuery.data.school_name,
      address: settingsQuery.data.address ?? '',
      phone: settingsQuery.data.phone ?? '',
      email: settingsQuery.data.email ?? '',
      timezone: settingsQuery.data.timezone,
      currency: settingsQuery.data.currency,
      date_format: settingsQuery.data.date_format,
      logo_url: settingsQuery.data.logo_url ?? '',
    })
  }, [form, settingsQuery.data])

  const saveSettings = useMutation({
    mutationFn: async (value: SettingsForm) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.from('school_settings').upsert({
        id: 1,
        ...value,
        address: value.address || null,
        phone: value.phone || null,
        email: value.email || null,
        logo_url: value.logo_url || null,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'id' })
      if (error) throw error
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['school-settings'] }),
        queryClient.invalidateQueries({ queryKey: ['school-settings-brand'] }),
      ])
      toast.success('School settings saved')
    },
    onError: (error) => toast.error(error.message),
  })

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">School settings</h1>
        <p className="mt-1 text-sm text-slate-500">Configure the school identity, locale, and links to operational setup.</p>
      </header>

      {!isSupabaseConfigured && <Notice text="Connect Supabase to manage school settings." />}
      {settingsQuery.error && <ErrorPanel message={settingsQuery.error.message} />}

      <div className="grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
        <form onSubmit={form.handleSubmit((value) => saveSettings.mutate(value))} className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-blue-50 text-blue-800"><Building2 size={20} /></span>
            <div><h2 className="font-bold">School identity</h2><p className="text-xs text-slate-500">These details are shared across school operations.</p></div>
          </div>
          {settingsQuery.isLoading ? <p className="py-8 text-center text-sm text-slate-500">Loading settings…</p> : <>
            <Field label="School name"><input {...form.register('school_name')} className="form-input" required /></Field>
            <Field label="Address"><textarea {...form.register('address')} className="form-input min-h-20" /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Phone"><input {...form.register('phone')} type="tel" className="form-input" /></Field>
              <Field label="Contact email"><input {...form.register('email')} type="email" className="form-input" /></Field>
            </div>
            <Field label="Logo URL (optional)"><input {...form.register('logo_url')} type="url" className="form-input" placeholder="https://…" /></Field>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <Field label="Timezone"><input {...form.register('timezone')} className="form-input" required /></Field>
              <Field label="Currency code"><input {...form.register('currency')} className="form-input uppercase" maxLength={3} required /></Field>
              <Field label="Date format"><select {...form.register('date_format')} className="form-input"><option>DD/MM/YYYY</option><option>MM/DD/YYYY</option><option>YYYY-MM-DD</option></select></Field>
            </div>
            {Object.values(form.formState.errors).map((error, index) => error?.message && <p key={index} className="mt-2 text-xs text-red-700">{error.message}</p>)}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              {settingsQuery.data?.updated_at && <p className="text-xs text-slate-400">Last saved {new Date(settingsQuery.data.updated_at).toLocaleString()}</p>}
              <button disabled={saveSettings.isPending || settingsQuery.isLoading || !isSupabaseConfigured} className="rounded-lg bg-[#123b68] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                {saveSettings.isPending ? 'Saving…' : 'Save school settings'}
              </button>
            </div>
          </>}
        </form>

        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between gap-3">
            <div><h2 className="font-bold">Active academic year</h2><p className="mt-1 text-xs text-slate-500">Used as the current year across academic workflows.</p></div>
            <CalendarDays className="text-teal-700" size={20} />
          </div>
          {academicYearQuery.error ? <ErrorPanel message={academicYearQuery.error.message} /> : academicYearQuery.isLoading ? <p className="py-6 text-sm text-slate-500">Loading academic year…</p> : academicYearQuery.data ? (
            <div className="mt-4 rounded-lg bg-slate-50 p-4">
              <p className="font-semibold">{academicYearQuery.data.name}</p>
              <p className="mt-1 text-sm text-slate-600">{academicYearQuery.data.start_date} – {academicYearQuery.data.end_date}</p>
            </div>
          ) : <p className="mt-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-800">No academic year is active. Set one in Academics.</p>}
          <Link to="/admin/academics" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-blue-800 hover:underline">Manage academic years <ArrowUpRight size={15} /></Link>
        </section>
      </div>

      <section>
        <h2 className="mb-3 font-bold">Configuration areas</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {configurationLinks.map(({ title, description, to, icon: Icon }) => (
            <Link key={to} to={to} className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 hover:border-blue-300 hover:bg-blue-50/40">
              <span className="flex min-w-0 items-center gap-3"><Icon className="shrink-0 text-[#123b68]" size={19} /><span><span className="block font-semibold">{title}</span><span className="mt-1 block text-xs text-slate-500">{description}</span></span></span>
              <ArrowUpRight className="shrink-0 text-slate-400" size={16} />
            </Link>
          ))}
        </div>
      </section>

      <AccessManagementPanel />
      <p className="text-xs text-slate-500">School settings and account administration are protected by the database <code>settings.manage</code> permission. Super Admin permissions and the last active Super Admin account are protected from accidental changes.</p>
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="mt-3 block text-sm font-medium">{label}{children}</label>
}

function Notice({ text }: { text: string }) {
  return <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-800">{text}</p>
}

function ErrorPanel({ message }: { message: string }) {
  return <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{message}</p>
}
