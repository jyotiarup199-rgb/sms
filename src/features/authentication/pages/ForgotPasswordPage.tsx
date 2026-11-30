import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { isSupabaseConfigured } from '../../../lib/supabase-config'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setLoading(true)
    if (!isSupabaseConfigured) {
      toast.info('Password recovery requires Supabase configuration')
      setLoading(false)
      return
    }
    try {
      const { supabase } = await import('../../../lib/supabase')
      if (!supabase) throw new Error('Supabase authentication is unavailable')
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/login`,
      })
      if (error) toast.error(error.message)
      else toast.success('Password recovery email sent')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to send recovery email')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="grid min-h-[calc(100vh-64px)] place-items-center bg-slate-50 px-5">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
        <h1 className="text-2xl font-bold">Reset password</h1>
        <p className="mt-2 text-sm text-slate-500">Enter your email to receive a secure recovery link.</p>
        <form className="mt-6 space-y-4" onSubmit={submit}>
          <input value={email} onChange={(event) => setEmail(event.target.value)} type="email" required className="w-full rounded-lg border border-slate-300 px-3 py-2.5" placeholder="you@school.edu" />
          <button disabled={loading} className="w-full rounded-lg bg-[#123b68] px-4 py-3 font-semibold text-white disabled:opacity-60">
            {loading ? 'Sending...' : 'Send recovery link'}
          </button>
        </form>
        <Link to="/login" className="mt-5 flex items-center gap-2 text-sm font-medium text-slate-600"><ArrowLeft size={16} /> Back to login</Link>
      </div>
    </main>
  )
}
