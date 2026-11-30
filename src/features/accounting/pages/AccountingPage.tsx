import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { isSupabaseConfigured, supabase } from '../../../lib/supabase'

const accountSchema = z.object({
  name: z.string().trim().min(2).max(100),
  account_type: z.enum(['cash', 'bank', 'other']),
  opening_balance: z.coerce.number(),
})
const transactionSchema = z.object({
  account_id: z.uuid(),
  transaction_type: z.enum(['income', 'expense']),
  amount: z.coerce.number().positive(),
  description: z.string().trim().min(3).max(250),
  transaction_date: z.iso.date(),
  reference: z.string().trim().max(100),
})
type Account = { id: string; name: string; account_type: string; opening_balance: number }
type Transaction = { id: string; account_id: string; transaction_type: string; amount: number; description: string | null; transaction_date: string; reference: string | null }
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 })

export function AccountingPage() {
  const [today] = useState(() => new Date().toISOString().slice(0, 10))
  const queryClient = useQueryClient()
  const accountForm = useForm({ resolver: zodResolver(accountSchema), defaultValues: { name: '', account_type: 'bank' as const, opening_balance: 0 } })
  const transactionForm = useForm({ resolver: zodResolver(transactionSchema), defaultValues: { account_id: '', transaction_type: 'expense' as const, amount: 0, description: '', transaction_date: today, reference: '' } })

  const accountsQuery = useQuery({
    queryKey: ['accounting-accounts'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('accounts').select('id,name,account_type,opening_balance').order('name')
      if (error) throw error
      return data as Account[]
    },
  })
  const transactionsQuery = useQuery({
    queryKey: ['financial-transactions'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('financial_transactions')
        .select('id,account_id,transaction_type,amount,description,transaction_date,reference')
        .order('transaction_date', { ascending: false }).limit(500)
      if (error) throw error
      return data as Transaction[]
    },
  })

  const addAccount = useMutation({
    mutationFn: async (value: z.infer<typeof accountSchema>) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.from('accounts').insert(value)
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['accounting-accounts'] }); accountForm.reset(); toast.success('Account created') },
    onError: (error) => toast.error(error.message),
  })
  const addTransaction = useMutation({
    mutationFn: async (value: z.infer<typeof transactionSchema>) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.from('financial_transactions').insert({
        ...value,
        description: value.description.trim(),
        reference: value.reference || null,
      })
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['financial-transactions'] }); transactionForm.reset({ account_id: '', transaction_type: 'expense', amount: 0, description: '', transaction_date: today, reference: '' }); toast.success('Cashbook transaction recorded') },
    onError: (error) => toast.error(error.message),
  })

  const accountName = (id: string) => accountsQuery.data?.find((account) => account.id === id)?.name ?? 'Unknown account'

  return (
    <div>
      <header><h1 className="text-2xl font-bold">Accounting & cashbook</h1><p className="mt-1 text-sm text-slate-500">Maintain school cash/bank accounts and record income or expenses as append-only transactions.</p></header>
      {!isSupabaseConfigured && <p className="mt-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-800">Connect Supabase to manage accounting records.</p>}
      <div className="mt-6 grid gap-5 lg:grid-cols-[.8fr_1.2fr]">
        <div className="space-y-5">
          <form onSubmit={accountForm.handleSubmit((value) => addAccount.mutate(value))} className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Add ledger account</h2>
            <Field label="Account name"><input {...accountForm.register('name')} className="form-input" required /></Field>
            <label className="mt-3 block text-sm font-medium">Type<select {...accountForm.register('account_type')} className="form-input"><option value="bank">Bank</option><option value="cash">Cash</option><option value="other">Other</option></select></label>
            <Field label="Opening balance (INR)"><input {...accountForm.register('opening_balance')} type="number" step="0.01" className="form-input" required /></Field>
            <Submit pending={addAccount.isPending} text="Create account" />
          </form>

          <form onSubmit={transactionForm.handleSubmit((value) => addTransaction.mutate(value))} className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Record transaction</h2>
            <label className="mt-3 block text-sm font-medium">Account<select {...transactionForm.register('account_id')} className="form-input" required><option value="">Select account</option>{accountsQuery.data?.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
            <label className="mt-3 block text-sm font-medium">Transaction type<select {...transactionForm.register('transaction_type')} className="form-input"><option value="income">Income</option><option value="expense">Expense</option></select></label>
            <Field label="Amount (INR)"><input {...transactionForm.register('amount')} type="number" min="0.01" step="0.01" className="form-input" required /></Field>
            <Field label="Description"><input {...transactionForm.register('description')} className="form-input" required /></Field>
            <Field label="Transaction date"><input {...transactionForm.register('transaction_date')} type="date" className="form-input" required /></Field>
            <Field label="Reference (optional)"><input {...transactionForm.register('reference')} className="form-input" /></Field>
            <Submit pending={addTransaction.isPending} text="Save transaction" />
          </form>
        </div>

        <div className="space-y-5">
          <section className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Accounts</h2>{accountsQuery.error ? <ErrorPanel message={accountsQuery.error.message} /> : !accountsQuery.data?.length ? <Empty text="Create a cash or bank account to start the ledger." /> : <ul className="mt-3 divide-y">{accountsQuery.data.map((account) => <li key={account.id} className="flex justify-between gap-3 py-3 text-sm"><span>{account.name}<span className="ml-2 text-xs text-slate-500">{account.account_type}</span></span><strong>{money.format(Number(account.opening_balance))}</strong></li>)}</ul>}</section>
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white"><div className="p-5"><h2 className="font-bold">Recent cashbook activity</h2><p className="mt-1 text-xs text-slate-500">Entries are recorded separately and are not rewritten when corrected.</p></div>{transactionsQuery.error ? <ErrorPanel message={transactionsQuery.error.message} /> : !transactionsQuery.data?.length ? <Empty text="No financial transactions recorded." /> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-slate-500"><tr><th className="px-4 py-3">Date / account</th><th className="px-4 py-3">Description</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Amount</th></tr></thead><tbody>{transactionsQuery.data.map((transaction) => <tr key={transaction.id} className="border-t border-slate-100"><td className="px-4 py-3">{transaction.transaction_date}<p className="text-xs text-slate-500">{accountName(transaction.account_id)}</p></td><td className="px-4 py-3">{transaction.description ?? transaction.reference ?? '—'}</td><td className="px-4 py-3 capitalize">{transaction.transaction_type}</td><td className={`px-4 py-3 font-semibold ${transaction.transaction_type === 'income' ? 'text-emerald-700' : 'text-red-700'}`}>{money.format(Number(transaction.amount))}</td></tr>)}</tbody></table></div>}</section>
        </div>
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) { return <label className="mt-3 block text-sm font-medium">{label}{children}</label> }
function Submit({ pending, text }: { pending: boolean; text: string }) { return <button disabled={pending} className="mt-4 flex items-center gap-2 rounded-lg bg-[#123b68] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><Plus size={15} />{pending ? 'Saving…' : text}</button> }
function Empty({ text }: { text: string }) { return <p className="p-6 text-center text-sm text-slate-500">{text}</p> }
function ErrorPanel({ message }: { message: string }) { return <p role="alert" className="p-4 text-sm text-red-700">{message}</p> }
