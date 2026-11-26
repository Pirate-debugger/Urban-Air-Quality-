import { useId, useState, type ReactNode } from 'react';
import { Table2 } from 'lucide-react';

interface AccessibleChartTableProps {
  title: string;
  summary: string;
  tableCaption: string;
  headers: readonly string[];
  rows: readonly (readonly (string | number)[])[];
  children: ReactNode;
}

export function AccessibleChartTable({
  title,
  summary,
  tableCaption,
  headers,
  rows,
  children,
}: AccessibleChartTableProps) {
  const [showTable, setShowTable] = useState(false);
  const tableRegionId = useId();

  return (
    <div className="chart-box">
      <div className="header-inner">
        <div>
          <h3 className="subsection-heading">{title}</h3>
          <p className="field-hint">{summary}</p>
        </div>
        <button
          type="button"
          className="btn btn--secondary no-print"
          aria-expanded={showTable}
          aria-controls={tableRegionId}
          onClick={() => {
            setShowTable((prev) => !prev);
          }}
        >
          <Table2 size={16} aria-hidden="true" />
          {showTable ? 'Hide data table' : 'View accessible data table'}
        </button>
      </div>

      {children}

      {showTable && (
        <div
          id={tableRegionId}
          className="data-table-wrap"
          role="region"
          aria-label={tableCaption}
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- WCAG 2.1.1: horizontally scrollable table wrapper must be keyboard-focusable on mobile viewports
          tabIndex={0}
        >
          <table className="data-table">
            <caption className="sr-only">{tableCaption}</caption>
            <thead>
              <tr>
                {headers.map((header) => (
                  <th key={header} scope="col">
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.map(String).join('|')}>
                  {row.map((cell, cellIdx) => (
                    <td key={`${headers.at(cellIdx) ?? cellIdx}-${String(cell)}`}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
