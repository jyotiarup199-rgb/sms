import { useQuery } from '@tanstack/react-query'
import { Download, Printer } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useAuth } from '../../../app/providers/auth-context'
import { printTableDocument } from '../../../lib/print-document'
import { isSupabaseConfigured, supabase } from '../../../lib/supabase'

const reportOptions = [
  { id: 'class_strength', title: 'Class strength', permission: 'students.view' },
  { id: 'attendance_daily', title: 'Daily attendance', permission: 'attendance.view' },
  { id: 'fee_collection', title: 'Fee collection', permission: 'fees.collect' },
  { id: 'library_overdue', title: 'Overdue library books', permission: 'library.manage' },
  { id: 'operating_finances', title: 'Operating finances', permission: 'accounting.manage' },
] as const
type ReportKey = typeof reportOptions[number]['id']
type ReportRow = Record<string, string | number | boolean | null>

function todayInSchoolTimezone() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
}

export function ReportsPage() {
  const { permissions, roles } = useAuth()
  const isSuperAdmin = roles.includes('Super Admin')
  const availableReports = reportOptions.filter((option) => isSuperAdmin || permissions.includes(option.permission))
  const [report, setReport] = useState<ReportKey>(availableReports[0]?.id ?? 'class_strength')
  const [startDate, setStartDate] = useState(() => `${todayInSchoolTimezone().slice(0, 7)}-01`)
  const [endDate, setEndDate] = useState(todayInSchoolTimezone)
  const selectedReport = reportOptions.find((option) => option.id === report)

  const reportQuery = useQuery({
    queryKey: ['erp-report', report, startDate, endDate],
    enabled: isSupabaseConfigured && availableReports.some((option) => option.id === report),
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      if (endDate < startDate && report !== 'class_strength' && report !== 'library_overdue') {
        throw new Error('End date cannot be before start date')
      }
      const { data, error } = await supabase.rpc('get_erp_report', {
        p_report: report,
        p_start_date: startDate || null,
        p_end_date: endDate || null,
      })
      if (error) throw error
      if (!Array.isArray(data)) throw new Error('The report returned an unexpected data format')
      return data as ReportRow[]
    },
  })

  const rows = reportQuery.data ?? []
  const columnKeys = rows.length ? Object.keys(rows[0]) : []
  const columns = columnKeys.map((key) => ({ key, label: key.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()) }))

  function downloadCsv() {
    if (!rows.length) {
      toast.error('There are no report rows to export')
      return
    }
    const csvCell = (value: unknown) => {
      let text = String(value ?? '')
      if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
      return `"${text.replace(/"/g, '""')}"`
    }
    const content = [
      columns.map((column) => csvCell(column.label)).join(','),
      ...rows.map((row) => columns.map(({ key }) => csvCell(row[key])).join(',')),
    ].join('\r\n')
    const blob = new Blob(['\uFEFF', content], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${report}-${startDate || 'all'}-${endDate || 'all'}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  function printReport() {
    if (!rows.length) {
      toast.error('There are no report rows to print')
      return
    }
    try {
      printTableDocument(selectedReport?.title ?? 'School report', columns, rows.map((row) => {
        const printable: Record<string, string | number | null> = {}
        for (const key of columnKeys) {
          const value = row[key]
          printable[key] = value == null || typeof value === 'string' || typeof value === 'number' ? value : String(value)
        }
        return printable
      }))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to print this report')
    }
  }

  return (
    <div>
      <header><h1 className="text-2xl font-bold">Reports & exports</h1><p className="mt-1 text-sm text-slate-500">Run permission-scoped reports from database summaries and export CSV or print-ready PDF.</p></header>
      {!isSupabaseConfigured && <p className="mt-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-800">Connect Supabase to run reports.</p>}
      {!availableReports.length && <p className="mt-4 rounded-lg bg-slate-100 p-4 text-sm text-slate-600">Your role does not currently have access to a report dataset.</p>}
      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm font-medium">Report<select value={report} onChange={(event) => setReport(event.target.value as ReportKey)} className="form-input">{availableReports.map((option) => <option key={option.id} value={option.id}>{option.title}</option>)}</select></label>
          {report !== 'class_strength' && report !== 'library_overdue' && <>
            <label className="text-sm font-medium">From<input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} className="form-input" /></label>
            <label className="text-sm font-medium">To<input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} className="form-input" /></label>
          </>}
          <div className="flex items-end gap-2"><button onClick={downloadCsv} disabled={!rows.length} className="flex items-center gap-2 rounded-lg bg-[#123b68] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"><Download size={15} />CSV</button><button onClick={printReport} disabled={!rows.length} className="flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium disabled:opacity-50"><Printer size={15} />Print / PDF</button></div>
        </div>
        {reportQuery.error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{reportQuery.error.message}</p>}
        <div className="mt-5 overflow-x-auto rounded-lg border border-slate-200">
          {reportQuery.isLoading ? <p className="p-8 text-center text-sm text-slate-500">Loading report…</p> : !rows.length ? <p className="p-8 text-center text-sm text-slate-500">No records match this report and date range.</p> : <table className="w-full text-left text-sm"><thead className="bg-slate-50 text-slate-500"><tr>{columns.map((column) => <th key={column.key} className="whitespace-nowrap px-4 py-3">{column.label}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={index} className="border-t border-slate-100">{columns.map((column) => <td key={column.key} className="whitespace-nowrap px-4 py-3">{String(row[column.key] ?? '—')}</td>)}</tr>)}</tbody></table>}
        </div>
        <p className="mt-3 text-xs text-slate-500">Sensitive reports are authorized in the database. Print / PDF uses your browser’s print dialog; no financial or student data is uploaded to an external document service.</p>
      </section>
    </div>
  )
}
