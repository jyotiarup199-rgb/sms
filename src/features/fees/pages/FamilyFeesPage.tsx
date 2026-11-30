import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CreditCard, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'
import { useAuth } from '../../../app/providers/auth-context'
import { isSupabaseConfigured, supabase } from '../../../lib/supabase'

declare global {
  interface Window {
    Razorpay?: new (options: {
      key: string
      amount: number
      currency: string
      name: string
      description: string
      order_id: string
      prefill: { email?: string }
      theme: { color: string }
      handler: () => void
      modal: { ondismiss: () => void }
    }) => { open: () => void; on: (event: string, handler: (response: { error?: { description?: string } }) => void) => void }
  }
}

const orderSchema = z.object({
  keyId: z.string().min(1),
  orderId: z.string().min(1),
  amount: z.number().int().positive(),
  currency: z.literal('INR'),
  paymentId: z.uuid(),
  invoiceNumber: z.string(),
  name: z.string(),
})
type Invoice = { id: string; invoice_number: string; total_amount: number; paid_amount: number; due_date: string | null; status: string }
type Payment = { id: string; invoice_id: string; receipt_number: string; amount: number; method: string; status: string; paid_at: string | null }
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 })
let razorpayCheckoutLoad: Promise<void> | undefined

async function loadRazorpayCheckout() {
  if (window.Razorpay) return
  if (!razorpayCheckoutLoad) {
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.async = true
    script.dataset.razorpayCheckout = 'true'
    razorpayCheckoutLoad = new Promise<void>((resolve, reject) => {
      script.onload = () => resolve()
      script.onerror = () => reject(new Error('Unable to load Razorpay checkout'))
      document.head.append(script)
    }).then(() => {
      if (!window.Razorpay) throw new Error('Razorpay checkout did not initialize')
    }).catch((error: unknown) => {
      script.remove()
      razorpayCheckoutLoad = undefined
      throw error
    })
  }
  await razorpayCheckoutLoad
}

export function FamilyFeesPage() {
  const { user } = useAuth()
  const [startingInvoiceId, setStartingInvoiceId] = useState('')
  const queryClient = useQueryClient()
  const invoicesQuery = useQuery({
    queryKey: ['family-fee-invoices', user?.id],
    enabled: isSupabaseConfigured && Boolean(user),
    queryFn: async () => {
      if (!supabase || !user) throw new Error('Sign in to load fee invoices')
      const { data, error } = await supabase.from('fee_invoices').select('id,invoice_number,total_amount,paid_amount,due_date,status').order('created_at', { ascending: false }).limit(200)
      if (error) throw error
      return data as Invoice[]
    },
  })
  const paymentsQuery = useQuery({
    queryKey: ['family-fee-payments', user?.id],
    enabled: isSupabaseConfigured && Boolean(user),
    queryFn: async () => {
      if (!supabase || !user) throw new Error('Sign in to load fee payments')
      const { data, error } = await supabase.from('payments').select('id,invoice_id,receipt_number,amount,method,status,paid_at').order('created_at', { ascending: false }).limit(300)
      if (error) throw error
      return data as Payment[]
    },
  })

  async function beginPayment(invoice: Invoice) {
    if (!supabase) {
      toast.error('Supabase is not configured')
      return
    }
    setStartingInvoiceId(invoice.id)
    try {
      const { data, error } = await supabase.functions.invoke('create-payment-order', { body: { invoiceId: invoice.id } })
      if (error) throw error
      const order = orderSchema.parse(data)
      await loadRazorpayCheckout()
      const checkout = new window.Razorpay!({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: order.name,
        description: `Fee invoice ${order.invoiceNumber}`,
        order_id: order.orderId,
        prefill: { email: user?.email },
        theme: { color: '#123b68' },
        handler: () => {
          setStartingInvoiceId('')
          toast.success('Payment submitted. The invoice updates after the school verifies the Razorpay webhook.')
          window.setTimeout(() => {
            void queryClient.invalidateQueries({ queryKey: ['family-fee-invoices', user?.id] })
            void queryClient.invalidateQueries({ queryKey: ['family-fee-payments', user?.id] })
          }, 3000)
        },
        modal: { ondismiss: () => setStartingInvoiceId('') },
      })
      checkout.on('payment.failed', (response) => {
        setStartingInvoiceId('')
        toast.error(response.error?.description ?? 'Payment was not completed')
      })
      checkout.open()
    } catch (error) {
      setStartingInvoiceId('')
      toast.error(error instanceof Error ? error.message : 'Unable to start online payment')
    }
  }

  const invoiceById = new Map((invoicesQuery.data ?? []).map((invoice) => [invoice.id, invoice]))

  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-bold">Family fee account</h1><p className="mt-1 text-sm text-slate-500">Review linked-student invoices, payment status, and receipts.</p></div><button onClick={() => { void invoicesQuery.refetch(); void paymentsQuery.refetch() }} className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"><RefreshCw size={15} />Refresh</button></header>
      {!isSupabaseConfigured && <p className="mt-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-800">Connect Supabase to view family fee records.</p>}
      {invoicesQuery.error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-4 text-sm text-red-700">{invoicesQuery.error.message}</p>}
      <section className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white">
        <h2 className="p-5 font-bold">Invoices</h2>
        {invoicesQuery.isLoading ? <p className="p-8 text-center text-sm text-slate-500">Loading invoices…</p> : !invoicesQuery.data?.length ? <p className="p-8 text-center text-sm text-slate-500">No linked-student fee invoices were found.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-slate-500"><tr><th className="px-4 py-3">Invoice</th><th className="px-4 py-3">Due</th><th className="px-4 py-3">Total</th><th className="px-4 py-3">Paid</th><th className="px-4 py-3">Balance</th><th className="px-4 py-3">Status / action</th></tr></thead><tbody>{invoicesQuery.data.map((invoice) => { const balance = Number(invoice.total_amount) - Number(invoice.paid_amount); return <tr key={invoice.id} className="border-t border-slate-100"><td className="px-4 py-3 font-medium">{invoice.invoice_number}</td><td className="px-4 py-3">{invoice.due_date ?? '—'}</td><td className="px-4 py-3">{money.format(Number(invoice.total_amount))}</td><td className="px-4 py-3">{money.format(Number(invoice.paid_amount))}</td><td className="px-4 py-3">{money.format(balance)}</td><td className="px-4 py-3"><span className="mr-3">{invoice.status}</span>{balance > 0 && <button onClick={() => void beginPayment(invoice)} disabled={Boolean(startingInvoiceId)} className="inline-flex items-center gap-1 rounded bg-[#123b68] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"><CreditCard size={13} />{startingInvoiceId === invoice.id ? 'Starting…' : 'Pay online'}</button>}</td></tr> })}</tbody></table></div>}
      </section>
      <section className="mt-5 rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Payments & receipts</h2>{paymentsQuery.error && <p role="alert" className="mt-3 text-sm text-red-700">{paymentsQuery.error.message}</p>}{!paymentsQuery.data?.length ? <p className="py-6 text-center text-sm text-slate-500">No payment records yet.</p> : <ul className="mt-3 divide-y">{paymentsQuery.data.map((payment) => <li key={payment.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><span><strong>{payment.receipt_number}</strong><span className="ml-2 text-slate-500">{invoiceById.get(payment.invoice_id)?.invoice_number ?? ''} · {payment.method}</span></span><span>{money.format(Number(payment.amount))} · {payment.status}{payment.paid_at ? ` · ${new Date(payment.paid_at).toLocaleDateString()}` : ''}</span></li>)}</ul>}</section>
      <p className="mt-4 rounded-lg bg-blue-50 p-4 text-xs text-blue-800">Online payments remain pending until Razorpay’s signed webhook is verified server-side. A browser checkout callback alone never marks an invoice paid.</p>
    </div>
  )
}
