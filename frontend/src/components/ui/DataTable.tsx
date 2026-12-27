import type { ReactNode } from "react";
import Skeleton from "./Skeleton";

export interface DataColumn<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  align?: "start" | "center" | "end";
  width?: string;
  /** Hide this column on narrow screens to keep the table readable. */
  hideOnMobile?: boolean;
}

interface DataTableProps<T> {
  columns: DataColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  /** Accessible name for the table (visually hidden). */
  caption: string;
  loading?: boolean;
  loadingRows?: number;
  /** Rendered instead of the table when there are no rows. */
  empty?: ReactNode;
}

function cellClass<T>(column: DataColumn<T>): string {
  return [
    column.align && column.align !== "start" && `table__cell--${column.align}`,
    column.hideOnMobile && "table__cell--hide-mobile",
  ]
    .filter(Boolean)
    .join(" ");
}

/** Responsive data table: scrolls horizontally when it cannot fit. */
export default function DataTable<T>({
  columns,
  rows,
  rowKey,
  caption,
  loading = false,
  loadingRows = 5,
  empty,
}: DataTableProps<T>) {
  if (!loading && rows.length === 0 && empty) {
    return <div className="table-wrap table-wrap--empty">{empty}</div>;
  }

  return (
    <div className="table-wrap" role="region" aria-label={caption} tabIndex={0}>
      <table className="table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} scope="col" className={cellClass(column)} style={{ width: column.width }}>
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading
            ? Array.from({ length: loadingRows }, (_, row) => (
                <tr key={`skeleton-${row}`}>
                  {columns.map((column) => (
                    <td key={column.key} className={cellClass(column)}>
                      <Skeleton height="1rem" width={column.align === "end" ? "40%" : "70%"} />
                    </td>
                  ))}
                </tr>
              ))
            : rows.map((row) => (
                <tr key={rowKey(row)}>
                  {columns.map((column) => (
                    <td key={column.key} className={cellClass(column)}>
                      {column.cell(row)}
                    </td>
                  ))}
                </tr>
              ))}
        </tbody>
      </table>
    </div>
  );
}
