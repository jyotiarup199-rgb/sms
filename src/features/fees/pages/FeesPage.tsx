import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleDollarSign, Plus, Printer, ReceiptText } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { isSupabaseConfigured, supabase } from '../../../lib/supabase'
import { useAuth } from '../../../app/providers/auth-context'
import { printTableDocument } from '../../../lib/print-document'

const invoiceSchema = z.object({
  student_id: z.uuid('Select a student'),
  description: z.string().trim().min(1, 'Description is required').max(150),
  amount: z.coerce.number().positive('Amount must be greater than zero'),
  due_date: z.union([z.literal(''), z.iso.date()]),
})
const paymentSchema = z.object({
  invoice_id: z.uuid(),
  amount: z.coerce.number().positive(),
  method: z.enum(['cash', 'bank_transfer', 'upi', 'cheque', 'other']),
  reference: z.string().trim().max(100),
})
const categorySchema = z.object({ name: z.string().trim().min(1).max(100) })
const structureSchema = z.object({
  name: z.string().trim().min(1).max(100),
  academic_year_id: z.union([z.literal(''), z.uuid()]),
  class_id: z.union([z.literal(''), z.uuid()]),
})
const structureItemSchema = z.object({
  category_id: z.uuid(),
  amount: z.coerce.number().positive(),
  due_date: z.union([z.literal(''), z.iso.date()]),
})
const adjustmentSchema = z.object({
  amount: z.coerce.number().refine((amount) => amount !== 0, 'Adjustment must not be zero'),
  reason: z.string().trim().min(3).max(500),
})
const refundSchema = z.object({
  amount: z.coerce.number().positive(),
  reason: z.string().trim().min(3).max(500),
})
type ModuleStudent = { id: string; student_code: string; display_name: string; class_name: string | null; section_name: string | null }
type Invoice = { id: string; invoice_number: string; student_id: string; due_date: string | null; status: string; total_amount: number; paid_amount: number; created_at: string }
type Payment = { id: string; invoice_id: string; receipt_number: string; amount: number; method: string; reference: string | null; status: string; paid_at: string | null }
type Action = { invoice: Invoice; mode: 'collect' | 'history' | 'adjust' }
type FeeCategory = { id: string; name: string; active: boolean }
type FeeStructure = { id: string; name: string; academic_year_id: string | null; class_id: string | null; active: boolean }
type AcademicYear = { id: string; name: string }
type ClassRow = { id: string; name: string }
type FeeStructureItem = { id: string; category_id: string; amount: number; due_date: string | null }

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 })

export function FeesPage() {
  const [action, setAction] = useState<Action | null>(null)
  const [refundPayment, setRefundPayment] = useState<Payment | null>(null)
  const [selectedStructure, setSelectedStructure] = useState('')
  const [invoiceStudentId, setInvoiceStudentId] = useState('')
  const queryClient = useQueryClient()
  const { permissions, roles } = useAuth()
  const canRefund = permissions.includes('fees.refund') || roles.includes('Super Admin')
  const invoiceForm = useForm({ resolver: zodResolver(invoiceSchema), defaultValues: { student_id: '', description: '', amount: 0, due_date: '' } })
  const paymentForm = useForm({ resolver: zodResolver(paymentSchema), defaultValues: { invoice_id: '', amount: 0, method: 'cash' as const, reference: '' } })
  const categoryForm = useForm({ resolver: zodResolver(categorySchema), defaultValues: { name: '' } })
  const structureForm = useForm({ resolver: zodResolver(structureSchema), defaultValues: { name: '', academic_year_id: '', class_id: '' } })
  const structureItemForm = useForm({ resolver: zodResolver(structureItemSchema), defaultValues: { category_id: '', amount: 0, due_date: '' } })
  const adjustmentForm = useForm({ resolver: zodResolver(adjustmentSchema), defaultValues: { amount: 0, reason: '' } })
  const refundForm = useForm({ resolver: zodResolver(refundSchema), defaultValues: { amount: 0, reason: '' } })

  const studentsQuery = useQuery({
    queryKey: ['module-students', 'fees'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.rpc('list_module_students', { p_module: 'fees' })
      if (error) throw error
      return data as ModuleStudent[]
    },
  })
  const invoicesQuery = useQuery({
    queryKey: ['fee-invoices'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('fee_invoices')
        .select('id,invoice_number,student_id,due_date,status,total_amount,paid_amount,created_at')
        .order('created_at', { ascending: false }).limit(200)
      if (error) throw error
      return data as Invoice[]
    },
  })
  const paymentsQuery = useQuery({
    queryKey: ['fee-payments'],
    enabled: isSupabaseConfigured && action?.mode === 'history',
    queryFn: async () => {
      if (!supabase || !action) throw new Error('Select an invoice')
      const { data, error } = await supabase.from('payments')
        .select('id,invoice_id,receipt_number,amount,method,reference,status,paid_at')
        .eq('invoice_id', action.invoice.id).order('created_at', { ascending: false })
      if (error) throw error
      return data as Payment[]
    },
  })
  const categoriesQuery = useQuery({
    queryKey: ['fee-categories'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('fee_categories').select('id,name,active').order('name')
      if (error) throw error
      return data as FeeCategory[]
    },
  })
  const yearsQuery = useQuery({
    queryKey: ['academic-years'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('academic_years').select('id,name').order('start_date', { ascending: false })
      if (error) throw error
      return data as AcademicYear[]
    },
  })
  const classesQuery = useQuery({
    queryKey: ['classes'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('classes').select('id,name').order('level')
      if (error) throw error
      return data as ClassRow[]
    },
  })
  const structuresQuery = useQuery({
    queryKey: ['fee-structures'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('fee_structures').select('id,name,academic_year_id,class_id,active').order('name')
      if (error) throw error
      return data as FeeStructure[]
    },
  })
  const structureItemsQuery = useQuery({
    queryKey: ['fee-structure-items', selectedStructure],
    enabled: isSupabaseConfigured && Boolean(selectedStructure),
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('fee_structure_items').select('id,category_id,amount,due_date').eq('fee_structure_id', selectedStructure)
      if (error) throw error
      return data as FeeStructureItem[]
    },
  })
  const createInvoice = useMutation({
    mutationFn: async (value: z.infer<typeof invoiceSchema>) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.rpc('create_fee_invoice', {
        p_student_id: value.student_id,
        p_description: value.description,
        p_amount: value.amount,
        p_due_date: value.due_date || null,
      })
      if (error) throw error
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['fee-invoices'] })
      invoiceForm.reset({ student_id: '', description: '', amount: 0, due_date: '' })
      toast.success('Invoice created')
    },
    onError: (error) => toast.error(error.message),
  })
  const collectPayment = useMutation({
    mutationFn: async (value: z.infer<typeof paymentSchema>) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.rpc('process_offline_fee_payment', {
        p_invoice_id: value.invoice_id,
        p_amount: value.amount,
        p_method: value.method,
        p_reference: value.reference || null,
      })
      if (error) throw error
      return data
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['fee-invoices'] }),
        queryClient.invalidateQueries({ queryKey: ['fee-payments'] }),
      ])
      paymentForm.reset()
      setAction(null)
      toast.success('Payment recorded and receipt number generated')
    },
    onError: (error) => toast.error(error.message),
  })
  const adjustInvoice = useMutation({
    mutationFn: async (value: z.infer<typeof adjustmentSchema>) => {
      if (!supabase || !action || action.mode !== 'adjust') throw new Error('Select an invoice to adjust')
      const { error } = await supabase.rpc('process_fee_adjustment', {
        p_invoice_id: action.invoice.id,
        p_amount: value.amount,
        p_reason: value.reason,
      })
      if (error) throw error
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['fee-invoices'] })
      adjustmentForm.reset()
      setAction(null)
      toast.success('Invoice adjustment recorded in the financial history')
    },
    onError: (error) => toast.error(error.message),
  })
  const processRefund = useMutation({
    mutationFn: async (value: z.infer<typeof refundSchema>) => {
      if (!supabase || !refundPayment) throw new Error('Select a payment to refund')
      const { error } = await supabase.rpc('process_fee_refund', {
        p_payment_id: refundPayment.id,
        p_amount: value.amount,
        p_reason: value.reason,
      })
      if (error) throw error
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['fee-invoices'] }),
        queryClient.invalidateQueries({ queryKey: ['fee-payments'] }),
      ])
      refundForm.reset()
      setRefundPayment(null)
      toast.success('Refund recorded; original payment history was retained')
    },
    onError: (error) => toast.error(error.message),
  })
  const createCategory = useMutation({
    mutationFn: async (value: z.infer<typeof categorySchema>) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.from('fee_categories').insert(value)
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['fee-categories'] }); categoryForm.reset(); toast.success('Fee category added') },
    onError: (error) => toast.error(error.message),
  })
  const createStructure = useMutation({
    mutationFn: async (value: z.infer<typeof structureSchema>) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.from('fee_structures').insert({
        name: value.name, academic_year_id: value.academic_year_id || null, class_id: value.class_id || null,
      })
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['fee-structures'] }); structureForm.reset(); toast.success('Fee structure created') },
    onError: (error) => toast.error(error.message),
  })
  const createStructureItem = useMutation({
    mutationFn: async (value: z.infer<typeof structureItemSchema>) => {
      if (!supabase || !selectedStructure) throw new Error('Select a fee structure')
      const { error } = await supabase.from('fee_structure_items').insert({
        fee_structure_id: selectedStructure, category_id: value.category_id, amount: value.amount, due_date: value.due_date || null,
      })
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['fee-structure-items', selectedStructure] }); structureItemForm.reset(); toast.success('Structure line added') },
    onError: (error) => toast.error(error.message),
  })
  const generateStructureInvoice = useMutation({
    mutationFn: async ({ studentId, structureId }: { studentId: string; structureId: string }) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.rpc('create_invoice_from_fee_structure', { p_student_id: studentId, p_fee_structure_id: structureId })
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['fee-invoices'] }); toast.success('Invoice generated from fee structure') },
    onError: (error) => toast.error(error.message),
  })

  const studentById = new Map((studentsQuery.data ?? []).map((student) => [student.id, student]))
  const dueTotal = (invoicesQuery.data ?? []).reduce((total, invoice) => total + Math.max(0, Number(invoice.total_amount) - Number(invoice.paid_amount)), 0)
  const openCount = (invoicesQuery.data ?? []).filter((invoice) => Number(invoice.total_amount) > Number(invoice.paid_amount)).length

  function openCollect(invoice: Invoice) {
    paymentForm.reset({ invoice_id: invoice.id, amount: Number(invoice.total_amount) - Number(invoice.paid_amount), method: 'cash', reference: '' })
    setAction({ invoice, mode: 'collect' })
  }
  function printReceipt(payment: Payment, invoice: Invoice) {
    const student = studentById.get(invoice.student_id)
    try {
      printTableDocument('Fee payment receipt', [
        { key: 'label', label: 'Receipt detail' },
        { key: 'value', label: 'Value' },
      ], [
        { label: 'Receipt number', value: payment.receipt_number },
        { label: 'Student', value: student ? `${student.display_name} · ${student.student_code}` : invoice.student_id },
        { label: 'Invoice', value: invoice.invoice_number },
        { label: 'Amount received', value: money.format(Number(payment.amount)) },
        { label: 'Method', value: payment.method },
        { label: 'Reference', value: payment.reference },
        { label: 'Remaining balance', value: money.format(Math.max(0, Number(invoice.total_amount) - Number(invoice.paid_amount))) },
        { label: 'Paid at', value: payment.paid_at ? new Date(payment.paid_at).toLocaleString() : '—' },
      ])
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to print receipt')
    }
  }

  return (
    <div>
      <header><h1 className="text-2xl font-bold">Fee management</h1><p className="mt-1 text-sm text-slate-500">Create invoices, collect offline payments, and review receipts.</p></header>
      {!isSupabaseConfigured && <Empty text="Connect Supabase to manage fee records." />}
      <section className="mt-6 grid gap-4 sm:grid-cols-2"><Summary label="Open invoices" value={String(openCount)} /><Summary label="Outstanding balance" value={money.format(dueTotal)} /></section>
      <section className="mt-5 grid gap-5 xl:grid-cols-[.8fr_1.2fr]">
        <form onSubmit={invoiceForm.handleSubmit((value) => createInvoice.mutate(value))} className="h-fit rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold">Create fee invoice</h2>
          <div className="mt-4 space-y-3">
            <label className="block text-sm font-medium">Student<select {...invoiceForm.register('student_id')} className="form-input"><option value="">Select student</option>{studentsQuery.data?.map((student) => <option key={student.id} value={student.id}>{student.display_name} · {student.student_code}</option>)}</select>{invoiceForm.formState.errors.student_id && <ErrorText text={invoiceForm.formState.errors.student_id.message} />}</label>
            <Field label="Fee description"><input {...invoiceForm.register('description')} className="form-input" placeholder="Tuition fee - Term 1" /></Field>
            <Field label="Amount (INR)"><input {...invoiceForm.register('amount')} type="number" min="0.01" step="0.01" className="form-input" /></Field>
            <Field label="Due date"><input {...invoiceForm.register('due_date')} type="date" className="form-input" /></Field>
          </div>
          <button disabled={createInvoice.isPending} className="mt-5 flex items-center gap-2 rounded-lg bg-[#123b68] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><Plus size={16} />{createInvoice.isPending ? 'Creating…' : 'Create invoice'}</button>
        </form>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <h2 className="p-5 font-bold">Invoices</h2>
          {invoicesQuery.isLoading ? <Empty text="Loading invoices…" /> : invoicesQuery.error ? <ErrorPanel message={invoicesQuery.error.message} /> : !invoicesQuery.data?.length ? <Empty text="No invoices yet." /> : (
            <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-slate-500"><tr><th className="px-4 py-3">Invoice / student</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Balance</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Actions</th></tr></thead><tbody>
              {invoicesQuery.data.map((invoice) => { const student = studentById.get(invoice.student_id); const balance = Number(invoice.total_amount) - Number(invoice.paid_amount); return <tr key={invoice.id} className="border-t border-slate-100"><td className="px-4 py-3"><p className="font-semibold">{invoice.invoice_number}</p><p className="text-xs text-slate-500">{student ? `${student.display_name} · ${student.student_code}` : invoice.student_id}</p></td><td className="px-4 py-3">{money.format(Number(invoice.total_amount))}</td><td className="px-4 py-3">{money.format(balance)}</td><td className="px-4 py-3">{invoice.status}</td><td className="px-4 py-3"><div className="flex gap-2">{balance > 0 && <button onClick={() => openCollect(invoice)} className="rounded border border-slate-200 px-2 py-1 text-xs">Collect</button>}<button onClick={() => { adjustmentForm.reset({ amount: 0, reason: '' }); setAction({ invoice, mode: 'adjust' }) }} className="rounded border border-slate-200 px-2 py-1 text-xs">Adjust</button><button onClick={() => setAction({ invoice, mode: 'history' })} className="rounded border border-slate-200 p-1.5" aria-label="Payment history"><ReceiptText size={14} /></button></div></td></tr> })}</tbody></table></div>
          )}
        </div>
      </section>
      <section className="mt-5 grid gap-5 xl:grid-cols-3">
        <form onSubmit={categoryForm.handleSubmit((value) => createCategory.mutate(value))} className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Fee categories</h2><div className="mt-4 flex gap-2"><input {...categoryForm.register('name')} className="form-input mt-0" placeholder="Tuition, transport…" /><button disabled={createCategory.isPending} aria-label="Add fee category" className="rounded-lg bg-[#123b68] px-3 text-white"><Plus size={16} /></button></div><div className="mt-4 flex flex-wrap gap-2">{categoriesQuery.data?.map((category) => <span key={category.id} className="rounded-full bg-slate-100 px-3 py-1 text-xs">{category.name}{!category.active ? ' · inactive' : ''}</span>)}</div></form>
        <form onSubmit={structureForm.handleSubmit((value) => createStructure.mutate(value))} className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Fee structure</h2><div className="mt-4 space-y-3"><Field label="Name"><input {...structureForm.register('name')} className="form-input" placeholder="2026-27 annual fees" /></Field><label className="block text-sm font-medium">Academic year<select {...structureForm.register('academic_year_id')} className="form-input"><option value="">All years</option>{yearsQuery.data?.map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}</select></label><label className="block text-sm font-medium">Class<select {...structureForm.register('class_id')} className="form-input"><option value="">All classes</option>{classesQuery.data?.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label></div><button disabled={createStructure.isPending} className="mt-5 rounded-lg bg-[#123b68] px-4 py-2 text-sm font-semibold text-white">{createStructure.isPending ? 'Saving…' : 'Create structure'}</button></form>
        <div className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Configure fee items</h2><label className="mt-4 block text-sm font-medium">Fee structure<select value={selectedStructure} onChange={(event) => setSelectedStructure(event.target.value)} className="form-input"><option value="">Select structure</option>{structuresQuery.data?.map((structure) => <option key={structure.id} value={structure.id}>{structure.name}</option>)}</select></label>{selectedStructure && <form onSubmit={structureItemForm.handleSubmit((value) => createStructureItem.mutate(value))} className="mt-3 space-y-3"><label className="block text-sm font-medium">Category<select {...structureItemForm.register('category_id')} className="form-input"><option value="">Select category</option>{categoriesQuery.data?.filter((category) => category.active).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label><Field label="Amount (INR)"><input {...structureItemForm.register('amount')} type="number" min="0.01" step="0.01" className="form-input" /></Field><Field label="Due date"><input {...structureItemForm.register('due_date')} type="date" className="form-input" /></Field><button disabled={createStructureItem.isPending} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">{createStructureItem.isPending ? 'Saving…' : 'Add fee item'}</button></form>}{selectedStructure && <ul className="mt-3 divide-y text-sm">{structureItemsQuery.data?.map((item) => <li key={item.id} className="flex justify-between py-2"><span>{categoriesQuery.data?.find((category) => category.id === item.category_id)?.name ?? 'Fee item'}{item.due_date ? ` · due ${item.due_date}` : ''}</span><span>{money.format(Number(item.amount))}</span></li>)}</ul>}</div>
      </section>
      <section className="mt-5 flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-5"><div><h2 className="font-bold">Generate invoice from structure</h2><p className="mt-1 text-xs text-slate-500">The server verifies the student’s class and prevents duplicate structure invoices.</p></div><label className="text-sm font-medium">Student<select value={invoiceStudentId} onChange={(event) => setInvoiceStudentId(event.target.value)} className="form-input min-w-56"><option value="">Select student</option>{studentsQuery.data?.map((student) => <option key={student.id} value={student.id}>{student.display_name} · {student.student_code}</option>)}</select></label><label className="text-sm font-medium">Fee structure<select value={selectedStructure} onChange={(event) => setSelectedStructure(event.target.value)} className="form-input min-w-48"><option value="">Select structure</option>{structuresQuery.data?.filter((structure) => structure.active).map((structure) => <option key={structure.id} value={structure.id}>{structure.name}</option>)}</select></label><button onClick={() => generateStructureInvoice.mutate({ studentId: invoiceStudentId, structureId: selectedStructure })} disabled={!invoiceStudentId || !selectedStructure || generateStructureInvoice.isPending} className="rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{generateStructureInvoice.isPending ? 'Generating…' : 'Generate invoice'}</button></section>

      {action?.mode === 'collect' && <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/40 p-4"><form onSubmit={paymentForm.handleSubmit((value) => collectPayment.mutate(value))} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <h2 className="text-xl font-bold">Collect payment</h2><p className="mt-1 text-sm text-slate-500">{action.invoice.invoice_number} · remaining {money.format(Number(action.invoice.total_amount) - Number(action.invoice.paid_amount))}</p>
        <input type="hidden" {...paymentForm.register('invoice_id')} />
        <div className="mt-5 space-y-3"><Field label="Amount"><input {...paymentForm.register('amount')} type="number" min="0.01" step="0.01" className="form-input" /></Field><label className="block text-sm font-medium">Method<select {...paymentForm.register('method')} className="form-input"><option value="cash">Cash</option><option value="bank_transfer">Bank transfer</option><option value="upi">UPI</option><option value="cheque">Cheque</option><option value="other">Other</option></select></label><Field label="Reference (optional)"><input {...paymentForm.register('reference')} className="form-input" /></Field></div>
        <div className="mt-6 flex justify-end gap-3"><button type="button" onClick={() => setAction(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancel</button><button disabled={collectPayment.isPending} className="rounded-lg bg-[#123b68] px-4 py-2 text-sm font-semibold text-white">{collectPayment.isPending ? 'Recording…' : 'Record payment'}</button></div>
      </form></div>}

      {action?.mode === 'adjust' && <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/40 p-4"><form onSubmit={adjustmentForm.handleSubmit((value) => adjustInvoice.mutate(value))} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"><h2 className="text-xl font-bold">Adjust invoice</h2><p className="mt-1 text-sm text-slate-500">{action.invoice.invoice_number} · current total {money.format(Number(action.invoice.total_amount))}</p><Field label="Adjustment amount (+ charge / − credit)"><input {...adjustmentForm.register('amount')} type="number" step="0.01" className="form-input" required /></Field><Field label="Reason"><textarea {...adjustmentForm.register('reason')} className="form-input min-h-20" required /></Field><p className="mt-2 text-xs text-slate-500">Adjustments remain in the audit ledger. Credits cannot reduce the invoice below the amount already paid.</p><div className="mt-5 flex justify-end gap-3"><button type="button" onClick={() => setAction(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancel</button><button disabled={adjustInvoice.isPending} className="rounded-lg bg-[#123b68] px-4 py-2 text-sm font-semibold text-white">{adjustInvoice.isPending ? 'Saving…' : 'Record adjustment'}</button></div></form></div>}

      {action?.mode === 'history' && <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/40 p-4"><section className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl"><div className="flex justify-between"><div><h2 className="text-xl font-bold">Payment history</h2><p className="text-sm text-slate-500">{action.invoice.invoice_number}</p></div><button onClick={() => setAction(null)} className="text-slate-500">Close</button></div>{paymentsQuery.isLoading ? <Empty text="Loading payments…" /> : paymentsQuery.error ? <ErrorPanel message={paymentsQuery.error.message} /> : !paymentsQuery.data?.length ? <Empty text="No payments recorded." /> : <ul className="mt-4 divide-y">{paymentsQuery.data.map((payment) => <li key={payment.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"><span><strong>{payment.receipt_number}</strong><span className="ml-2 text-slate-500">{payment.method}</span><span className="block text-xs text-slate-500">{payment.paid_at ? new Date(payment.paid_at).toLocaleString() : payment.status}</span></span><span className="flex items-center gap-2">{money.format(Number(payment.amount))} · {payment.status}<button onClick={() => printReceipt(payment, action.invoice)} aria-label="Print payment receipt" className="rounded border border-slate-200 p-1.5"><Printer size={14} /></button>{canRefund && payment.status === 'completed' && payment.method !== 'online' && <button onClick={() => { refundForm.reset({ amount: Number(payment.amount), reason: '' }); setRefundPayment(payment) }} className="rounded border border-red-200 px-2 py-1 text-xs text-red-700">Refund</button>}</span></li>)}</ul>}</section></div>}

      {refundPayment && <div className="fixed inset-0 z-[70] grid place-items-center bg-slate-950/40 p-4"><form onSubmit={refundForm.handleSubmit((value) => processRefund.mutate(value))} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"><h2 className="text-xl font-bold">Record fee refund</h2><p className="mt-1 text-sm text-slate-500">{refundPayment.receipt_number} · original {money.format(Number(refundPayment.amount))}</p><Field label="Refund amount"><input {...refundForm.register('amount')} type="number" min="0.01" max={refundPayment.amount} step="0.01" className="form-input" required /></Field><Field label="Reason"><textarea {...refundForm.register('reason')} className="form-input min-h-20" required /></Field><p className="mt-2 text-xs text-slate-500">Refunds are recorded separately and reduce the invoice’s paid balance. Online gateway refunds require the configured provider.</p><div className="mt-5 flex justify-end gap-3"><button type="button" onClick={() => setRefundPayment(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancel</button><button disabled={processRefund.isPending} className="rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white">{processRefund.isPending ? 'Recording…' : 'Record refund'}</button></div></form></div>}
    </div>
  )
}

function Summary({ label, value }: { label: string; value: string }) { return <article className="rounded-xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-2xl font-bold">{value}</p></article> }
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="block text-sm font-medium">{label}{children}</label> }
function Empty({ text }: { text: string }) { return <div className="grid min-h-32 place-items-center p-5 text-center text-sm text-slate-500"><div><CircleDollarSign className="mx-auto mb-2 text-slate-400" />{text}</div></div> }
function ErrorPanel({ message }: { message: string }) { return <p role="alert" className="p-5 text-sm text-red-700">{message}</p> }
function ErrorText({ text }: { text?: string }) { return text ? <span className="mt-1 block text-xs text-red-600">{text}</span> : null }
