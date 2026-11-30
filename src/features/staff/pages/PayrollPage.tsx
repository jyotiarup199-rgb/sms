import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Banknote, Check, Plus, Printer } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { useAuth } from '../../../app/providers/auth-context'
import { isSupabaseConfigured, supabase } from '../../../lib/supabase'
import { printTableDocument } from '../../../lib/print-document'

const salarySchema = z.object({
  employee_id: z.uuid(),
  base_salary: z.coerce.number().nonnegative(),
  allowance_amount: z.coerce.number().nonnegative(),
  deduction_amount: z.coerce.number().nonnegative(),
  effective_from: z.iso.date(),
})
const componentSchema = z.object({
  employee_id: z.uuid(),
  component_name: z.string().trim().min(2).max(100),
  component_type: z.enum(['allowance', 'deduction']),
  amount: z.coerce.number().positive(),
  effective_from: z.iso.date(),
})
const payrollSchema = z.object({ period_start: z.iso.date(), period_end: z.iso.date() })
const leaveSchema = z.object({
  leave_type_id: z.uuid(),
  start_date: z.iso.date(),
  end_date: z.iso.date(),
  reason: z.string().trim().min(3).max(500),
}).refine((value) => value.end_date >= value.start_date, { path: ['end_date'], message: 'End date cannot be before start date' })

type Employee = { id: string; employee_id: string; first_name: string; last_name: string | null; department: string | null; employment_status: string }
type Salary = { id: string; employee_id: string; base_salary: number; allowance_amount: number; deduction_amount: number; effective_from: string; active: boolean }
type Component = { id: string; employee_id: string; component_name: string; component_type: 'allowance' | 'deduction'; amount: number; active: boolean }
type PayrollRun = { id: string; period_start: string; period_end: string; status: string }
type Payslip = { id: string; employee_id: string; gross_amount: number; allowance_amount: number; deductions: number; net_amount: number; payment_status: string }
type LeaveType = { id: string; name: string; paid: boolean }
type LeaveApplication = { id: string; applicant_id: string; leave_type_id: string; start_date: string; end_date: string; reason: string | null; status: string; created_at: string; review_remarks: string | null }

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 })

export function PayrollPage() {
  const { user } = useAuth()
  const [today] = useState(() => new Date().toISOString().slice(0, 10))
  const [selectedRunId, setSelectedRunId] = useState('')
  const [reviewNote, setReviewNote] = useState('')
  const queryClient = useQueryClient()
  const salaryForm = useForm({ resolver: zodResolver(salarySchema), defaultValues: { employee_id: '', base_salary: 0, allowance_amount: 0, deduction_amount: 0, effective_from: today } })
  const componentForm = useForm({ resolver: zodResolver(componentSchema), defaultValues: { employee_id: '', component_name: '', component_type: 'allowance' as const, amount: 0, effective_from: today } })
  const payrollForm = useForm({ resolver: zodResolver(payrollSchema), defaultValues: { period_start: '', period_end: '' } })
  const leaveForm = useForm({ resolver: zodResolver(leaveSchema) })

  const employeesQuery = useQuery({
    queryKey: ['payroll-employees'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('employees').select('id,employee_id,first_name,last_name,department,employment_status').eq('employment_status', 'active').order('first_name').limit(500)
      if (error) throw error
      return data as Employee[]
    },
  })
  const salariesQuery = useQuery({
    queryKey: ['salary-structures'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('salary_structures').select('id,employee_id,base_salary,allowance_amount,deduction_amount,effective_from,active').order('effective_from', { ascending: false }).limit(500)
      if (error) throw error
      return data as Salary[]
    },
  })
  const componentsQuery = useQuery({
    queryKey: ['salary-components'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('salary_components').select('id,employee_id,component_name,component_type,amount,active').eq('active', true).order('component_name').limit(500)
      if (error) throw error
      return data as Component[]
    },
  })
  const runsQuery = useQuery({
    queryKey: ['payroll-runs'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('payroll_runs').select('id,period_start,period_end,status').order('period_start', { ascending: false }).limit(100)
      if (error) throw error
      return data as PayrollRun[]
    },
  })
  const payslipsQuery = useQuery({
    queryKey: ['payslips', selectedRunId],
    enabled: isSupabaseConfigured && Boolean(selectedRunId),
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('payslips').select('id,employee_id,gross_amount,allowance_amount,deductions,net_amount,payment_status').eq('payroll_run_id', selectedRunId).order('employee_id')
      if (error) throw error
      return data as Payslip[]
    },
  })
  const leaveTypesQuery = useQuery({
    queryKey: ['leave-types'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('leave_types').select('id,name,paid').order('name')
      if (error) throw error
      return data as LeaveType[]
    },
  })
  const leaveQuery = useQuery({
    queryKey: ['leave-applications'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('leave_applications').select('id,applicant_id,leave_type_id,start_date,end_date,reason,status,created_at,review_remarks').order('created_at', { ascending: false }).limit(200)
      if (error) throw error
      return data as LeaveApplication[]
    },
  })

  const saveSalary = useMutation({
    mutationFn: async (value: z.infer<typeof salarySchema>) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.rpc('save_salary_structure', {
        p_employee_id: value.employee_id,
        p_base_salary: value.base_salary,
        p_allowance_amount: value.allowance_amount,
        p_deduction_amount: value.deduction_amount,
        p_effective_from: value.effective_from,
      })
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['salary-structures'] }); salaryForm.reset({ employee_id: '', base_salary: 0, allowance_amount: 0, deduction_amount: 0, effective_from: today }); toast.success('Salary structure saved; prior periods were retained') },
    onError: (error) => toast.error(error.message),
  })
  const addComponent = useMutation({
    mutationFn: async (value: z.infer<typeof componentSchema>) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.from('salary_components').insert(value)
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['salary-components'] }); componentForm.reset({ employee_id: '', component_name: '', component_type: 'allowance', amount: 0, effective_from: today }); toast.success('Recurring salary component added') },
    onError: (error) => toast.error(error.message),
  })
  const createRun = useMutation({
    mutationFn: async (value: z.infer<typeof payrollSchema>) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.rpc('calculate_payroll_run', { p_period_start: value.period_start, p_period_end: value.period_end })
      if (error) throw error
      return data as string
    },
    onSuccess: async (id) => { await queryClient.invalidateQueries({ queryKey: ['payroll-runs'] }); await queryClient.invalidateQueries({ queryKey: ['payslips', id] }); setSelectedRunId(id); toast.success('Draft payroll calculated from active salary structures') },
    onError: (error) => toast.error(error.message),
  })
  const approveRun = useMutation({
    mutationFn: async () => {
      if (!supabase || !selectedRunId) throw new Error('Select a payroll run')
      const { error } = await supabase.rpc('approve_payroll_run', { p_run_id: selectedRunId })
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['payroll-runs'] }); toast.success('Payroll run approved') },
    onError: (error) => toast.error(error.message),
  })
  const payEmployee = useMutation({
    mutationFn: async (slipId: string) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.rpc('record_salary_payment', { p_payslip_id: slipId, p_method: 'bank_transfer', p_reference: null })
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['payroll-runs'] }); await queryClient.invalidateQueries({ queryKey: ['payslips', selectedRunId] }); toast.success('Salary payment recorded') },
    onError: (error) => toast.error(error.message),
  })
  const addLeave = useMutation({
    mutationFn: async (value: z.infer<typeof leaveSchema>) => {
      if (!supabase || !user) throw new Error('Sign in before submitting a leave request')
      const { error } = await supabase.from('leave_applications').insert({ ...value, applicant_id: user.id })
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['leave-applications'] }); leaveForm.reset(); toast.success('Leave request submitted') },
    onError: (error) => toast.error(error.message),
  })
  const reviewLeave = useMutation({
    mutationFn: async ({ id, decision }: { id: string; decision: 'approved' | 'rejected' }) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.rpc('review_leave_application', { p_application_id: id, p_decision: decision, p_remarks: reviewNote || null })
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['leave-applications'] }); setReviewNote(''); toast.success('Leave request reviewed') },
    onError: (error) => toast.error(error.message),
  })

  const employeeName = (id: string) => {
    const employee = employeesQuery.data?.find((row) => row.id === id)
    return employee ? `${employee.first_name} ${employee.last_name ?? ''} · ${employee.employee_id}` : id.slice(0, 8)
  }
  const selectedRun = runsQuery.data?.find((run) => run.id === selectedRunId)
  const canApprove = selectedRun?.status === 'draft' && Boolean(payslipsQuery.data?.length)

  function printPayslip(slip: Payslip) {
    try {
      printTableDocument('Employee payslip', [
        { key: 'item', label: 'Salary item' },
        { key: 'amount', label: 'Amount' },
      ], [
        { item: 'Employee', amount: employeeName(slip.employee_id) },
        { item: 'Payroll period', amount: selectedRun ? `${selectedRun.period_start} to ${selectedRun.period_end}` : '—' },
        { item: 'Gross salary', amount: money.format(Number(slip.gross_amount)) },
        { item: 'Allowances', amount: money.format(Number(slip.allowance_amount)) },
        { item: 'Deductions', amount: money.format(Number(slip.deductions)) },
        { item: 'Net salary', amount: money.format(Number(slip.net_amount)) },
        { item: 'Payment status', amount: slip.payment_status },
      ])
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to print payslip')
    }
  }

  return (
    <div>
      <header><h1 className="text-2xl font-bold">Payroll & leave</h1><p className="mt-1 text-sm text-slate-500">Maintain salary history, calculate and approve payroll, record payments, and review leave.</p></header>
      {!isSupabaseConfigured && <Notice text="Connect Supabase to manage payroll and leave." />}
      <div className="mt-6 grid gap-5 xl:grid-cols-2">
        <form onSubmit={salaryForm.handleSubmit((value) => saveSalary.mutate(value))} className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold">Salary structure</h2><p className="mt-1 text-xs text-slate-500">Effective-dated changes preserve earlier salary periods.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium sm:col-span-2">Employee<select {...salaryForm.register('employee_id')} className="form-input" required><option value="">Select employee</option>{employeesQuery.data?.map((row) => <option key={row.id} value={row.id}>{employeeName(row.id)}</option>)}</select></label>
            <Field label="Base salary"><input {...salaryForm.register('base_salary')} type="number" min="0" step="0.01" className="form-input" required /></Field>
            <Field label="Fixed allowances"><input {...salaryForm.register('allowance_amount')} type="number" min="0" step="0.01" className="form-input" required /></Field>
            <Field label="Fixed deductions"><input {...salaryForm.register('deduction_amount')} type="number" min="0" step="0.01" className="form-input" required /></Field>
            <Field label="Effective from"><input {...salaryForm.register('effective_from')} type="date" className="form-input" required /></Field>
          </div>
          <Submit pending={saveSalary.isPending} text="Save salary structure" />
          <div className="mt-5 divide-y border-t">{(salariesQuery.data ?? []).slice(0, 6).map((salary) => <p key={salary.id} className="py-2 text-xs text-slate-600">{employeeName(salary.employee_id)} · {money.format(Number(salary.base_salary))} + {money.format(Number(salary.allowance_amount))} allowances · effective {salary.effective_from}{salary.active ? '' : ' · inactive'}</p>)}</div>
        </form>

        <form onSubmit={componentForm.handleSubmit((value) => addComponent.mutate(value))} className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold">Recurring pay components</h2><div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium sm:col-span-2">Employee<select {...componentForm.register('employee_id')} className="form-input" required><option value="">Select employee</option>{employeesQuery.data?.map((row) => <option key={row.id} value={row.id}>{employeeName(row.id)}</option>)}</select></label>
            <Field label="Component"><input {...componentForm.register('component_name')} className="form-input" placeholder="Travel allowance" required /></Field>
            <label className="text-sm font-medium">Type<select {...componentForm.register('component_type')} className="form-input"><option value="allowance">Allowance</option><option value="deduction">Deduction</option></select></label>
            <Field label="Amount"><input {...componentForm.register('amount')} type="number" min="0.01" step="0.01" className="form-input" required /></Field>
            <Field label="Effective from"><input {...componentForm.register('effective_from')} type="date" className="form-input" required /></Field>
          </div>
          <Submit pending={addComponent.isPending} text="Add component" />
          <ul className="mt-5 divide-y border-t">{(componentsQuery.data ?? []).slice(0, 8).map((item) => <li key={item.id} className="flex justify-between gap-3 py-2 text-xs"><span>{employeeName(item.employee_id)} · {item.component_name} ({item.component_type})</span><strong>{money.format(Number(item.amount))}</strong></li>)}</ul>
        </form>
      </div>

      <section className="mt-5 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-end justify-between gap-4"><div><h2 className="font-bold">Payroll run</h2><p className="mt-1 text-xs text-slate-500">Calculate only effective salary structures; approval and payment are separate steps.</p></div><form onSubmit={payrollForm.handleSubmit((value) => createRun.mutate(value))} className="flex flex-wrap items-end gap-3"><Field label="Period start"><input {...payrollForm.register('period_start')} type="date" className="form-input" required /></Field><Field label="Period end"><input {...payrollForm.register('period_end')} type="date" className="form-input" required /></Field><button disabled={createRun.isPending} className="rounded-lg bg-[#123b68] px-4 py-2.5 text-sm font-semibold text-white">{createRun.isPending ? 'Calculating…' : 'Calculate draft'}</button></form></div>
        <div className="mt-5 flex flex-wrap items-end gap-3"><label className="min-w-60 text-sm font-medium">Payroll period<select value={selectedRunId} onChange={(event) => setSelectedRunId(event.target.value)} className="form-input"><option value="">Select period</option>{runsQuery.data?.map((run) => <option key={run.id} value={run.id}>{run.period_start} – {run.period_end} · {run.status}</option>)}</select></label>{selectedRun && <span className="rounded-full bg-slate-100 px-3 py-2 text-xs">{selectedRun.status}</span>}{canApprove && <button onClick={() => approveRun.mutate()} disabled={approveRun.isPending} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white">{approveRun.isPending ? 'Approving…' : 'Approve payroll'}</button>}</div>
        {selectedRunId && (payslipsQuery.error ? <ErrorPanel message={payslipsQuery.error.message} /> : <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-slate-500"><tr><th className="px-3 py-2">Employee</th><th className="px-3 py-2">Gross</th><th className="px-3 py-2">Deductions</th><th className="px-3 py-2">Net pay</th><th className="px-3 py-2">Status / actions</th></tr></thead><tbody>{payslipsQuery.data?.map((slip) => <tr key={slip.id} className="border-t border-slate-100"><td className="px-3 py-3">{employeeName(slip.employee_id)}</td><td className="px-3 py-3">{money.format(Number(slip.gross_amount))}</td><td className="px-3 py-3">{money.format(Number(slip.deductions))}</td><td className="px-3 py-3 font-semibold">{money.format(Number(slip.net_amount))}</td><td className="px-3 py-3"><div className="flex items-center gap-2"><span>{slip.payment_status}</span><button onClick={() => printPayslip(slip)} aria-label="Print payslip" className="rounded border border-slate-200 p-1.5"><Printer size={14} /></button>{selectedRun?.status === 'approved' && slip.payment_status === 'unpaid' && <button onClick={() => payEmployee.mutate(slip.id)} disabled={payEmployee.isPending} className="rounded bg-emerald-700 px-2 py-1 text-xs text-white"><Banknote size={14} /></button>}</div></td></tr>)}</tbody></table></div>)}
      </section>

      <section className="mt-5 grid gap-5 xl:grid-cols-[.8fr_1.2fr]">
        <form onSubmit={leaveForm.handleSubmit((value) => addLeave.mutate(value))} className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold">Submit leave request</h2><div className="mt-4 space-y-3">
            <label className="block text-sm font-medium">Leave type<select {...leaveForm.register('leave_type_id')} className="form-input" required><option value="">Select type</option>{leaveTypesQuery.data?.map((type) => <option key={type.id} value={type.id}>{type.name}{type.paid ? ' · paid' : ' · unpaid'}</option>)}</select></label>
            <Field label="Start date"><input {...leaveForm.register('start_date')} type="date" className="form-input" required /></Field>
            <Field label="End date"><input {...leaveForm.register('end_date')} type="date" className="form-input" required /></Field>
            <Field label="Reason"><textarea {...leaveForm.register('reason')} className="form-input min-h-20" required /></Field>
          </div><Submit pending={addLeave.isPending} text="Submit request" />
        </form>
        <div className="rounded-xl border border-slate-200 bg-white p-5"><div className="flex items-center justify-between"><div><h2 className="font-bold">Leave approvals</h2><p className="mt-1 text-xs text-slate-500">Only pending requests can be approved or rejected.</p></div><input value={reviewNote} onChange={(event) => setReviewNote(event.target.value)} maxLength={500} placeholder="Optional review note" className="max-w-56 rounded border border-slate-200 px-3 py-2 text-xs" /></div>
          {leaveQuery.error ? <ErrorPanel message={leaveQuery.error.message} /> : <ul className="mt-4 divide-y">{leaveQuery.data?.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><div><p className="font-medium">{leaveTypesQuery.data?.find((type) => type.id === item.leave_type_id)?.name ?? 'Leave'} · {item.start_date} – {item.end_date}</p><p className="text-xs text-slate-500">{item.reason} · requester {item.applicant_id.slice(0, 8)} · {item.status}{item.review_remarks ? ` · ${item.review_remarks}` : ''}</p></div>{item.status === 'pending' && <div className="flex gap-2"><button onClick={() => reviewLeave.mutate({ id: item.id, decision: 'approved' })} className="flex items-center gap-1 rounded bg-emerald-700 px-2 py-1 text-xs text-white"><Check size={13} />Approve</button><button onClick={() => reviewLeave.mutate({ id: item.id, decision: 'rejected' })} className="rounded border border-slate-200 px-2 py-1 text-xs">Reject</button></div>}</li>)}</ul>}
        </div>
      </section>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="block text-sm font-medium">{label}{children}</label> }
function Submit({ pending, text }: { pending: boolean; text: string }) { return <button disabled={pending} className="mt-4 flex items-center gap-2 rounded-lg bg-[#123b68] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><Plus size={15} />{pending ? 'Saving…' : text}</button> }
function Notice({ text }: { text: string }) { return <p className="mt-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-800">{text}</p> }
function ErrorPanel({ message }: { message: string }) { return <p role="alert" className="mt-4 text-sm text-red-700">{message}</p> }
