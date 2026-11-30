import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from 'react-router-dom'
import { AlertCircle, GraduationCap, LoaderCircle } from 'lucide-react'
import { isSupabaseConfigured } from '../../../lib/supabase-config'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { useAuth } from '../../../app/providers/auth-context'

const schema = z.object({
  email: z.email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
})

type FormValues = z.infer<typeof schema>

export function LoginPage() {
  const navigate = useNavigate()
  const { user, roles, loading: authLoading, authorizationError } = useAuth()
  const [loading, setLoading] = useState(false)
  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
  })

  useEffect(() => {
    if (!user || authLoading || roles.length === 0) return
    const destinations: Array<[string[], string]> = [
      [['Super Admin', 'Principal', 'Vice Principal', 'Academic Admin', 'Admission Officer', 'Accountant', 'HR Manager', 'Librarian', 'Transport Manager', 'Receptionist'], '/admin/dashboard'],
      [['Teacher', 'Class Teacher'], '/teacher/dashboard'],
      [['Parent'], '/parent/dashboard'],
      [['Student'], '/student/dashboard'],
      [['Staff'], '/staff/dashboard'],
    ]
    const destination = destinations.find(([allowed]) => roles.some((role) => allowed.includes(role)))
    if (destination) navigate(destination[1], { replace: true })
  }, [authLoading, navigate, roles, user])

  async function submit(values: FormValues) {
    setLoading(true)
    if (!isSupabaseConfigured) {
      toast.error('Authentication is unavailable. Configure Supabase first.')
      setLoading(false)
      return
    }
    try {
      const { supabase } = await import('../../../lib/supabase')
      if (!supabase) throw new Error('Supabase authentication is unavailable')
      const { error } = await supabase.auth.signInWithPassword(values)
      if (error) toast.error(error.message)
      else toast.success('Signed in. Verifying your account access...')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to sign in')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="grid min-h-[calc(100vh-64px)] place-items-center bg-slate-50 px-5 py-10">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
        <div className="mb-7 text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-[#123b68] text-white"><GraduationCap /></span>
          <h1 className="mt-4 text-2xl font-bold">Welcome back</h1>
          <p className="mt-1 text-sm text-slate-500">Sign in to your school portal</p>
        </div>
        {!isSupabaseConfigured && <div role="alert" className="mb-5 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"><AlertCircle size={18} className="shrink-0" />Supabase is not configured. Sign-in is disabled.</div>}
        {authorizationError && <div role="alert" className="mb-5 flex gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900"><AlertCircle size={18} className="shrink-0" />{authorizationError}</div>}
        {user && !authLoading && roles.length === 0 && <div role="alert" className="mb-5 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"><AlertCircle size={18} className="shrink-0" />This account has no portal role assigned. Ask the school administrator to assign one.</div>}
        <form className="space-y-5" onSubmit={handleSubmit(submit)}>
          <div>
            <label className="mb-1.5 block text-sm font-medium">Email address</label>
            <input {...register('email')} type="email" className="w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-[#123b68] focus:ring-2 focus:ring-[#123b68]/10" placeholder="you@school.edu" />
            {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
          </div>
          <div>
            <div className="mb-1.5 flex justify-between"><label className="text-sm font-medium">Password</label><Link to="/forgot-password" className="text-sm text-[#123b68]">Forgot password?</Link></div>
            <input {...register('password')} type="password" className="w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-[#123b68] focus:ring-2 focus:ring-[#123b68]/10" />
            {errors.password && <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>}
          </div>
          <button disabled={loading || !isSupabaseConfigured} className="flex w-full items-center justify-center rounded-lg bg-[#123b68] px-4 py-3 font-semibold text-white hover:bg-[#0d3157] disabled:opacity-60">
            {loading ? <LoaderCircle className="animate-spin" size={18} /> : 'Sign in'}
          </button>
        </form>
      </div>
    </main>
  )
}
