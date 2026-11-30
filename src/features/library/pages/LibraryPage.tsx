import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BookOpen, Plus, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { isSupabaseConfigured, supabase } from '../../../lib/supabase'

const bookSchema = z.object({
  title: z.string().trim().min(1).max(200),
  author: z.string().trim().max(150),
  publisher: z.string().trim().max(150),
  isbn: z.string().trim().max(30),
  total_copies: z.coerce.number().int().min(1).max(500),
  category_id: z.union([z.literal(''), z.uuid()]),
})
const categorySchema = z.object({ name: z.string().trim().min(1).max(100) })
const issueSchema = z.object({ copy_id: z.uuid(), borrower_id: z.uuid(), due_at: z.iso.datetime({ local: true }) })
type Book = { id: string; title: string; author: string | null; publisher: string | null; isbn: string | null; total_copies: number; category_id: string | null }
type Copy = { id: string; book_id: string; copy_code: string; available: boolean }
type Category = { id: string; name: string }
type Issue = { id: string; copy_id: string; copy_code: string; book_title: string; borrower_id: string; borrower_name: string; issued_at: string; due_at: string; returned_at: string | null; fine_amount: number }
type Borrower = { id: string; full_name: string }

export function LibraryPage() {
  const [borrowerSearch, setBorrowerSearch] = useState('')
  const [fineDraft, setFineDraft] = useState<Record<string, string>>({})
  const queryClient = useQueryClient()
  const bookForm = useForm({ resolver: zodResolver(bookSchema), defaultValues: { title: '', author: '', publisher: '', isbn: '', total_copies: 1, category_id: '' } })
  const categoryForm = useForm({ resolver: zodResolver(categorySchema) })
  const issueForm = useForm({ resolver: zodResolver(issueSchema), defaultValues: { copy_id: '', borrower_id: '', due_at: '' } })

  const booksQuery = useQuery({
    queryKey: ['library-books'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('books').select('id,title,author,publisher,isbn,total_copies,category_id').order('title')
      if (error) throw error
      return data as Book[]
    },
  })
  const copiesQuery = useQuery({
    queryKey: ['library-copies'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('book_copies').select('id,book_id,copy_code,available').order('copy_code')
      if (error) throw error
      return data as Copy[]
    },
  })
  const categoriesQuery = useQuery({
    queryKey: ['library-categories'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('book_categories').select('id,name').order('name')
      if (error) throw error
      return data as Category[]
    },
  })
  const issuesQuery = useQuery({
    queryKey: ['library-issues'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.rpc('list_library_issue_history')
      if (error) throw error
      return data as Issue[]
    },
  })
  const borrowersQuery = useQuery({
    queryKey: ['library-borrowers', borrowerSearch],
    enabled: isSupabaseConfigured && borrowerSearch.trim().length >= 2,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.rpc('list_library_borrowers', { p_search: borrowerSearch.trim() })
      if (error) throw error
      return data as Borrower[]
    },
  })

  const createBook = useMutation({
    mutationFn: async (value: z.infer<typeof bookSchema>) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.rpc('create_library_book', {
        p_title: value.title, p_author: value.author, p_publisher: value.publisher,
        p_isbn: value.isbn, p_total_copies: value.total_copies, p_category_id: value.category_id || null,
      })
      if (error) throw error
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['library-books'] }),
        queryClient.invalidateQueries({ queryKey: ['library-copies'] }),
      ])
      bookForm.reset({ title: '', author: '', publisher: '', isbn: '', total_copies: 1, category_id: '' })
      toast.success('Book and copies added')
    },
    onError: (error) => toast.error(error.message),
  })
  const createCategory = useMutation({
    mutationFn: async (value: z.infer<typeof categorySchema>) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.from('book_categories').insert(value)
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['library-categories'] }); categoryForm.reset(); toast.success('Category created') },
    onError: (error) => toast.error(error.message),
  })
  const issueCopy = useMutation({
    mutationFn: async (value: z.infer<typeof issueSchema>) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const dueAt = new Date(value.due_at)
      if (Number.isNaN(dueAt.valueOf()) || dueAt <= new Date()) throw new Error('Choose a due date and time in the future')
      const { error } = await supabase.rpc('issue_book_copy', {
        p_copy_id: value.copy_id, p_borrower_id: value.borrower_id, p_due_at: dueAt.toISOString(),
      })
      if (error) throw error
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['library-issues'] }),
        queryClient.invalidateQueries({ queryKey: ['library-copies'] }),
      ])
      issueForm.reset({ copy_id: '', borrower_id: '', due_at: '' })
      setBorrowerSearch('')
      toast.success('Book copy issued')
    },
    onError: (error) => toast.error(error.message),
  })
  const returnCopy = useMutation({
    mutationFn: async ({ issue, fine }: { issue: Issue; fine: string }) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const fineAmount = Number(fine || 0)
      if (!Number.isFinite(fineAmount) || fineAmount < 0) throw new Error('Fine must be zero or a positive amount')
      const { error } = await supabase.rpc('return_book_issue', { p_issue_id: issue.id, p_fine: fineAmount })
      if (error) throw error
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['library-issues'] }),
        queryClient.invalidateQueries({ queryKey: ['library-copies'] }),
      ])
      toast.success('Book returned')
    },
    onError: (error) => toast.error(error.message),
  })
  const renewCopy = useMutation({
    mutationFn: async (issue: Issue) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const newDueDate = new Date(issue.due_at)
      newDueDate.setDate(newDueDate.getDate() + 14)
      const { error } = await supabase.rpc('renew_book_issue', { p_issue_id: issue.id, p_due_at: newDueDate.toISOString() })
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['library-issues'] }); toast.success('Book renewed for 14 days') },
    onError: (error) => toast.error(error.message),
  })

  const bookById = new Map((booksQuery.data ?? []).map((book) => [book.id, book]))
  const categoryById = new Map((categoriesQuery.data ?? []).map((category) => [category.id, category.name]))
  const availableCopies = (copiesQuery.data ?? []).filter((copy) => copy.available)
  const activeIssues = (issuesQuery.data ?? []).filter((issue) => !issue.returned_at)

  return (
    <div>
      <header><h1 className="text-2xl font-bold">Library</h1><p className="mt-1 text-sm text-slate-500">Maintain the catalogue and manage book circulation.</p></header>
      {!isSupabaseConfigured && <Empty text="Connect Supabase to manage library records." />}
      <section className="mt-6 grid gap-4 sm:grid-cols-3"><Summary label="Titles" value={String(booksQuery.data?.length ?? 0)} /><Summary label="Available copies" value={String(availableCopies.length)} /><Summary label="Books on loan" value={String(activeIssues.length)} /></section>
      <section className="mt-5 grid gap-5 xl:grid-cols-[.8fr_1.2fr]">
        <div className="space-y-5">
          <form onSubmit={bookForm.handleSubmit((value) => createBook.mutate(value))} className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Add catalogue title</h2><div className="mt-4 space-y-3"><Field label="Title"><input {...bookForm.register('title')} className="form-input" /></Field><Field label="Author"><input {...bookForm.register('author')} className="form-input" /></Field><Field label="Publisher"><input {...bookForm.register('publisher')} className="form-input" /></Field><Field label="ISBN"><input {...bookForm.register('isbn')} className="form-input" /></Field><label className="block text-sm font-medium">Category<select {...bookForm.register('category_id')} className="form-input"><option value="">Uncategorized</option>{categoriesQuery.data?.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label><Field label="Number of copies"><input {...bookForm.register('total_copies')} type="number" min="1" max="500" className="form-input" /></Field></div><Submit pending={createBook.isPending} text="Add book and copies" /></form>
          <form onSubmit={categoryForm.handleSubmit((value) => createCategory.mutate(value))} className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Add category</h2><div className="mt-3 flex gap-2"><input {...categoryForm.register('name')} className="form-input mt-0" placeholder="Fiction, Science…" /><button disabled={createCategory.isPending} aria-label="Add book category" className="rounded-lg bg-[#123b68] px-3 text-white"><Plus size={18} /></button></div><div className="mt-3 flex flex-wrap gap-2">{categoriesQuery.data?.map((category) => <span key={category.id} className="rounded-full bg-slate-100 px-3 py-1 text-xs">{category.name}</span>)}</div></form>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white"><h2 className="p-5 font-bold">Catalogue</h2>{booksQuery.isLoading ? <Empty text="Loading books…" /> : booksQuery.error ? <ErrorPanel message={booksQuery.error.message} /> : !booksQuery.data?.length ? <Empty text="No books added yet." /> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-slate-500"><tr><th className="px-4 py-3">Book</th><th className="px-4 py-3">Author / ISBN</th><th className="px-4 py-3">Copies</th></tr></thead><tbody>{booksQuery.data.map((book) => { const copies = copiesQuery.data?.filter((copy) => copy.book_id === book.id) ?? []; return <tr key={book.id} className="border-t border-slate-100"><td className="px-4 py-3 font-semibold">{book.title}<p className="text-xs font-normal text-slate-500">{categoryById.get(book.category_id ?? '') || 'Uncategorized'}</p></td><td className="px-4 py-3">{book.author || '—'}<p className="text-xs text-slate-500">{book.isbn || 'No ISBN'}</p></td><td className="px-4 py-3">{copies.filter((copy) => copy.available).length} / {book.total_copies} available</td></tr> })}</tbody></table></div>}</div>
      </section>
      <section className="mt-5 grid gap-5 xl:grid-cols-[.8fr_1.2fr]">
        <form onSubmit={issueForm.handleSubmit((value) => issueCopy.mutate(value))} className="h-fit rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Issue a copy</h2><div className="mt-4 space-y-3"><label className="block text-sm font-medium">Available copy<select {...issueForm.register('copy_id')} className="form-input"><option value="">Select copy</option>{availableCopies.map((copy) => <option key={copy.id} value={copy.id}>{bookById.get(copy.book_id)?.title ?? 'Book'} · {copy.copy_code}</option>)}</select></label><Field label="Borrower search"><input value={borrowerSearch} onChange={(event) => setBorrowerSearch(event.target.value)} className="form-input" placeholder="Type at least 2 characters" /></Field><label className="block text-sm font-medium">Borrower<select {...issueForm.register('borrower_id')} className="form-input"><option value="">Select borrower</option>{borrowersQuery.data?.map((borrower) => <option key={borrower.id} value={borrower.id}>{borrower.full_name}</option>)}</select></label><Field label="Due date and time"><input {...issueForm.register('due_at')} type="datetime-local" className="form-input" /></Field></div><Submit pending={issueCopy.isPending} text="Issue book" /></form>
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white"><h2 className="p-5 font-bold">Circulation</h2>{issuesQuery.isLoading ? <Empty text="Loading circulation…" /> : issuesQuery.error ? <ErrorPanel message={issuesQuery.error.message} /> : !issuesQuery.data?.length ? <Empty text="No book issues recorded." /> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-slate-500"><tr><th className="px-4 py-3">Book / copy</th><th className="px-4 py-3">Borrower</th><th className="px-4 py-3">Due</th><th className="px-4 py-3">Return</th></tr></thead><tbody>{issuesQuery.data.map((issue) => { const overdue = !issue.returned_at && new Date(issue.due_at) < new Date(); return <tr key={issue.id} className="border-t border-slate-100"><td className="px-4 py-3 font-medium">{issue.book_title}<p className="text-xs text-slate-500">{issue.copy_code}</p></td><td className="px-4 py-3">{issue.borrower_name}</td><td className="px-4 py-3">{new Date(issue.due_at).toLocaleDateString()}{overdue && <span className="ml-2 text-xs font-medium text-red-600">Overdue</span>}</td><td className="px-4 py-3">{issue.returned_at ? <span className="text-emerald-700">Returned · fine {issue.fine_amount}</span> : <div className="flex flex-wrap items-center gap-2"><input aria-label={`Fine for ${issue.book_title}`} type="number" min="0" step="0.01" value={fineDraft[issue.id] ?? '0'} onChange={(event) => setFineDraft((state) => ({ ...state, [issue.id]: event.target.value }))} className="w-20 rounded border border-slate-200 px-2 py-1" /><button onClick={() => returnCopy.mutate({ issue, fine: fineDraft[issue.id] ?? '0' })} disabled={returnCopy.isPending} className="flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs"><RotateCcw size={12} />Return</button><button onClick={() => renewCopy.mutate(issue)} disabled={renewCopy.isPending} className="rounded border border-slate-200 px-2 py-1 text-xs">Renew 14d</button></div>}</td></tr> })}</tbody></table></div>}</div>
      </section>
    </div>
  )
}

function Summary({ label, value }: { label: string; value: string }) { return <article className="rounded-xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-2xl font-bold">{value}</p></article> }
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="block text-sm font-medium">{label}{children}</label> }
function Submit({ pending, text }: { pending: boolean; text: string }) { return <button disabled={pending} className="mt-5 flex items-center gap-2 rounded-lg bg-[#123b68] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><Plus size={16} />{pending ? 'Saving…' : text}</button> }
function Empty({ text }: { text: string }) { return <div className="grid min-h-32 place-items-center p-5 text-center text-sm text-slate-500"><div><BookOpen className="mx-auto mb-2 text-slate-400" />{text}</div></div> }
function ErrorPanel({ message }: { message: string }) { return <p role="alert" className="p-5 text-sm text-red-700">{message}</p> }
