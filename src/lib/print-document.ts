export type PrintColumn = { key: string; label: string }

export function printTableDocument(
  title: string,
  columns: PrintColumn[],
  rows: Array<Record<string, string | number | null>>,
) {
  const printWindow = window.open('', '_blank')
  if (!printWindow) throw new Error('Allow pop-ups to print or save this document as PDF')

  const { document } = printWindow
  document.title = title

  const style = document.createElement('style')
  style.textContent = `
    body { font: 14px Arial, sans-serif; color: #172033; margin: 32px; }
    h1 { margin: 0 0 6px; font-size: 22px; }
    .school { color: #526174; margin-bottom: 24px; }
    table { width: 100%; border-collapse: collapse; margin-top: 20px; }
    th, td { border: 1px solid #d5dce5; padding: 9px; text-align: left; }
    th { background: #f0f4f8; }
    @media print { body { margin: 12mm; } }
  `
  document.head.append(style)

  const heading = document.createElement('h1')
  heading.textContent = title
  document.body.append(heading)

  const schoolName = document.createElement('p')
  schoolName.className = 'school'
  schoolName.textContent = 'North Valley Academy'
  document.body.append(schoolName)

  const table = document.createElement('table')
  const thead = document.createElement('thead')
  const headerRow = document.createElement('tr')
  for (const column of columns) {
    const header = document.createElement('th')
    header.textContent = column.label
    headerRow.append(header)
  }
  thead.append(headerRow)
  table.append(thead)

  const tbody = document.createElement('tbody')
  for (const row of rows) {
    const tableRow = document.createElement('tr')
    for (const column of columns) {
      const cell = document.createElement('td')
      cell.textContent = String(row[column.key] ?? '—')
      tableRow.append(cell)
    }
    tbody.append(tableRow)
  }
  table.append(tbody)
  document.body.append(table)

  window.setTimeout(() => {
    printWindow.focus()
    printWindow.print()
  }, 250)
}
