interface Props {
  /** The text of the control that opens the table. */
  summary: string
  /** The first column names each row; the others hold numbers. */
  columns: string[]
  rows: string[][]
}

/** The accessible text version of a chart. */
export function DataTable({ summary, columns, rows }: Props) {
  return (
    <details className="mt-auto pt-4">
      <summary className="w-fit cursor-pointer rounded-sm text-xs text-muted transition-colors hover:text-ink">
        {summary}
      </summary>
      <div
        role="region"
        aria-label={summary}
        tabIndex={0}
        className="mt-2 max-h-72 overflow-auto"
      >
        <table className="w-full text-left text-sm tabular-nums">
          <thead>
            <tr className="border-b border-line-strong text-muted">
              {columns.map((column, index) => (
                <th
                  key={column}
                  scope="col"
                  className={`py-1.5 pr-3 font-medium ${index > 0 ? 'text-right' : ''}`}
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, ...values]) => (
              <tr key={name} className="border-b border-line last:border-0">
                <th scope="row" className="py-1.5 pr-3 font-normal">
                  {name}
                </th>
                {values.map((value, index) => (
                  <td key={columns[index + 1]} className="py-1.5 pr-3 text-right">
                    {value}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
