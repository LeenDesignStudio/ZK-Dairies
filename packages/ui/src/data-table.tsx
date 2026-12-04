'use client';

import {
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type SortingState,
  type RowData,
  type Updater,
} from '@tanstack/react-table';
import { useMemo, type ReactNode } from 'react';
import { downloadCsv, toCsv } from './csv.js';
import { EmptyState } from './empty-state.js';

const features = tableFeatures({
  rowPaginationFeature,
  rowSortingFeature,
});

export type DataSort = { id: string; desc: boolean };

export type DataColumn<T> = {
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  csv: (row: T) => string;
  sortable?: boolean;
};

export type DataTableLabels = {
  previous: string;
  next: string;
  page: string;
  export: string;
  emptyTitle: string;
  emptyDescription: string;
};

function applyUpdater<TValue>(updater: Updater<TValue>, current: TValue): TValue {
  if (typeof updater === 'function') {
    return (updater as (old: TValue) => TValue)(current);
  }
  return updater;
}

export function DataTable<T>({
  rows,
  columns,
  total,
  page,
  pageSize,
  sort,
  onPageChange,
  onSortChange,
  filters,
  exportRows,
  exportName,
  labels,
}: {
  rows: T[];
  columns: DataColumn<T>[];
  total: number;
  page: number;
  pageSize: number;
  sort: DataSort | null;
  onPageChange: (page: number) => void;
  onSortChange: (sort: DataSort | null) => void;
  filters?: ReactNode;
  exportRows: T[];
  exportName: string;
  labels: DataTableLabels;
}) {
  const sorting: SortingState = sort ? [{ id: sort.id, desc: sort.desc }] : [];
  const defs = useMemo(
    () =>
      columns.map((column) => ({
        id: column.id,
        header: column.header,
        accessorFn: (row: T) => column.csv(row),
        enableSorting: column.sortable === true,
      })),
    [columns],
  );
  const table = useTable({
    features,
    data: rows as unknown as RowData[],
    columns: defs,
    manualPagination: true,
    manualSorting: true,
    rowCount: total,
    enableSortingRemoval: true,
    state: {
      pagination: { pageIndex: Math.max(0, page - 1), pageSize },
      sorting,
    },
    onPaginationChange: (updater) => {
      const next = applyUpdater(updater, { pageIndex: Math.max(0, page - 1), pageSize });
      onPageChange(next.pageIndex + 1);
    },
    onSortingChange: (updater) => {
      const next = applyUpdater(updater, sorting);
      const first = next[0];
      onSortChange(first ? { id: first.id, desc: first.desc } : null);
    },
  });
  const pages = Math.max(1, table.getPageCount());
  const byId = new Map(columns.map((column) => [column.id, column]));

  function exportCsv(): void {
    downloadCsv(
      exportName,
      toCsv(
        columns.map((column) => column.header),
        exportRows.map((row) => columns.map((column) => column.csv(row))),
      ),
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">{filters}</div>
        <button
          type="button"
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          onClick={exportCsv}
        >
          {labels.export}
        </button>
      </div>
      {rows.length === 0 ? (
        <EmptyState title={labels.emptyTitle} description={labels.emptyDescription} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead>
              {table.getHeaderGroups().map((group) => (
                <tr key={group.id} className="border-b text-start">
                  {group.headers.map((header) => {
                    const column = byId.get(header.column.id);
                    const sorted = header.column.getIsSorted();
                    return (
                      <th key={header.id} className="py-2 pe-3 text-start font-medium">
                        {column?.sortable ? (
                          <button
                            type="button"
                            className="inline-flex items-center gap-1"
                            onClick={header.column.getToggleSortingHandler()}
                          >
                            {column.header}
                            {sorted === 'asc' ? '↑' : sorted === 'desc' ? '↓' : ''}
                          </button>
                        ) : (
                          column?.header
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index} className="border-b">
                  {columns.map((column) => (
                    <td key={column.id} className="py-2 pe-3 text-start">
                      {column.cell(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex items-center gap-3 text-sm">
        <button
          type="button"
          className="h-9 rounded-md border border-input bg-background px-3 disabled:opacity-50"
          disabled={!table.getCanPreviousPage()}
          onClick={() => table.previousPage()}
        >
          {labels.previous}
        </button>
        <span>{labels.page.replace('{page}', String(page)).replace('{pages}', String(pages))}</span>
        <button
          type="button"
          className="h-9 rounded-md border border-input bg-background px-3 disabled:opacity-50"
          disabled={!table.getCanNextPage()}
          onClick={() => table.nextPage()}
        >
          {labels.next}
        </button>
      </div>
    </div>
  );
}
