"use client";
import { useState } from "react";
import { flexRender, getCoreRowModel, getPaginationRowModel, getSortedRowModel, useReactTable } from "@tanstack/react-table";
import { ArrowUpDown, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { EmptyState, ErrorState, LoadingBlock } from "@/components/common";
import { cn } from "@/utils/cn";
// Server-style (IndexedDB query) pagination/sort by default; set clientSide for small in-memory arrays.
export default function DataTable({ columns, data = [], loading, error, onRetry, total, page = 1, limit = 20, onPage, onLimit, sort, onSort, clientSide, emptyText = "No records found", mobileCard, search, onSearch, toolbar, searchPlaceholder = "Search…" }) {
  const [csort, setCsort] = useState([]);
  const table = useReactTable({
    data, columns, getCoreRowModel: getCoreRowModel(),
    ...(clientSide ? { getPaginationRowModel: getPaginationRowModel(), getSortedRowModel: getSortedRowModel(), state: { sorting: csort }, onSortingChange: setCsort, initialState: { pagination: { pageSize: limit } } } : { manualPagination: true, manualSorting: true }),
  });
  const n = clientSide ? data.length : total ?? data.length;
  const pageIdx = clientSide ? table.getState().pagination.pageIndex + 1 : page;
  const size = clientSide ? table.getState().pagination.pageSize : limit;
  const pages = Math.max(1, Math.ceil(n / size));
  const rows = table.getRowModel().rows;
  const sortHead = (h) => {
    const key = h.column.columnDef.accessorKey; const can = key && h.column.columnDef.meta?.sortable !== false;
    const label = flexRender(h.column.columnDef.header, h.getContext());
    if (!can) return label;
    const click = clientSide ? h.column.getToggleSortingHandler() : () => onSort?.({ key, dir: sort?.key === key && sort.dir === "asc" ? "desc" : "asc" });
    return <button type="button" onClick={click} className="inline-flex items-center gap-1 uppercase">{label}<ArrowUpDown size={12} className={cn("opacity-40", sort?.key === key && "opacity-100")} /></button>;
  };
  return (
    <div className="card min-w-0">
      {(onSearch || toolbar) && (
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          {onSearch && <div className="relative min-w-[180px] flex-1"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder={searchPlaceholder} value={search} onChange={(e) => onSearch(e.target.value)} /></div>}
          <div className="flex flex-wrap items-center gap-2">{toolbar}</div>
        </div>
      )}
      {loading ? <LoadingBlock /> : error ? <ErrorState message={error} onRetry={onRetry} /> : !rows.length ? <EmptyState title={emptyText} /> : (
        <>
          {mobileCard && <div className="space-y-2 p-3 md:hidden">{rows.map((r) => <div key={r.id}>{mobileCard(r.original)}</div>)}</div>}
          <div className={cn("overflow-x-auto", mobileCard && "hidden md:block")}>
            <table className="w-full min-w-max border-collapse">
              <thead>{table.getHeaderGroups().map((hg) => <tr key={hg.id}>{hg.headers.map((h) => <th key={h.id} className="th">{h.isPlaceholder ? null : sortHead(h)}</th>)}</tr>)}</thead>
              <tbody>{rows.map((r) => <tr key={r.id} className="hover:bg-slate-50">{r.getVisibleCells().map((c) => <td key={c.id} className="td">{flexRender(c.column.columnDef.cell, c.getContext())}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border p-3 text-[13px] text-muted">
        <div className="flex items-center gap-2">Rows
          <select className="rounded-md border border-border bg-white px-2 py-1" value={size} onChange={(e) => (clientSide ? table.setPageSize(+e.target.value) : onLimit?.(+e.target.value))}>{[10, 20, 50, 100].map((s) => <option key={s}>{s}</option>)}</select>
          <span>{n ? `${(pageIdx - 1) * size + 1}–${Math.min(n, pageIdx * size)} of ${n}` : "0 records"}</span>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" aria-label="Previous page" disabled={pageIdx <= 1} onClick={() => (clientSide ? table.previousPage() : onPage?.(pageIdx - 1))} className="rounded-md border border-border p-1.5 disabled:opacity-40"><ChevronLeft size={16} /></button>
          <span className="px-2">Page {pageIdx} / {pages}</span>
          <button type="button" aria-label="Next page" disabled={pageIdx >= pages} onClick={() => (clientSide ? table.nextPage() : onPage?.(pageIdx + 1))} className="rounded-md border border-border p-1.5 disabled:opacity-40"><ChevronRight size={16} /></button>
        </div>
      </div>
    </div>
  );
}
