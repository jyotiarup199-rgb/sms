export function PlaceholderPage({ title }: { title: string }) {
  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-950">{title}</h1>
      <div className="mt-6 rounded-xl border border-slate-200 bg-white p-10 text-center">
        <p className="font-semibold text-slate-700">{title} workspace</p>
        <p className="mt-2 text-sm text-slate-500">Configure Supabase and database migrations to enable this module.</p>
      </div>
    </div>
  )
}
