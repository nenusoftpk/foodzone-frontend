"use client";
import { useState } from "react";
import { Printer, FileDown, FileSpreadsheet, FileText } from "lucide-react";
import { useQueryOpQuery } from "@/redux/api/dataApi";
import { PageHeader, Button, LoadingBlock, ErrorState, EmptyState } from "@/components/common";
import StatCard from "@/components/cards/StatCard";
import DataTable from "@/components/tables/DataTable";
import { DateFilter } from "@/components/filters/Filters";
import { SelectInput } from "@/components/forms/fields";
import { REPORTS } from "@/constants/reports";
import { useDateFilters } from "@/hooks/useDateFilters";
import { usePermission } from "@/hooks/usePermission";
import { formatMoney } from "@/utils/currency";
import { exportCSV, exportExcel, exportPDF } from "@/utils/exportHelpers";
import { label } from "@/constants/statuses";
import { errMsg } from "@/utils/apiError";
export default function ReportsPage() {
  const { can } = usePermission(); const df = useDateFilters("this_month"); const [type, setType] = useState("sales_daily");
  const { data, isLoading, error } = useQueryOpQuery({ op: "report", payload: { type, ...df.range } });
  const r = data?.data; const title = REPORTS.find((x) => x[0] === type)?.[1];
  const fmt = (c) => (v) => (c.money ? formatMoney(v) : ["name", "type"].includes(c.key) ? label(v) : v);
  const columns = (r?.columns || []).map((c) => ({ accessorKey: c.key, header: c.header, cell: ({ getValue }) => fmt(c)(getValue()) }));
  const ex = (r?.columns || []).map((c) => ({ header: c.header, accessor: (row) => row[c.key] }));
  const totals = (r?.columns || []).filter((c) => c.money).slice(0, 4).map((c) => ({ label: c.header, value: formatMoney(r.rows.reduce((s, x) => s + (+x[c.key] || 0), 0)) }));
  return (
    <div>
      <PageHeader title="Reports" subtitle="Filter, print and export. Exports include all filtered records, not just the visible page." actions={can("reports.export") && r && <><Button variant="outline" icon={Printer} onClick={() => window.print()}>Print</Button><Button variant="outline" icon={FileDown} onClick={() => exportPDF(type, ex, r.rows, title)}>PDF</Button><Button variant="outline" icon={FileSpreadsheet} onClick={() => exportExcel(type, ex, r.rows)}>Excel</Button><Button variant="outline" icon={FileText} onClick={() => exportCSV(type, ex, r.rows)}>CSV</Button></>} />
      <div className="mb-4 flex flex-wrap items-center gap-2 no-print"><div className="w-72 max-w-full"><SelectInput value={type} onChange={(e) => setType(e.target.value)} options={REPORTS.map(([value, label]) => ({ value, label }))} /></div><DateFilter state={df.state} setState={df.setState} /></div>
      {isLoading ? <LoadingBlock /> : error ? <ErrorState message={errMsg(error)} /> : <div className="print-area">
        <h2 className="mb-2 hidden text-lg font-bold print:block">{title}</h2>
        {totals.length > 0 && <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">{totals.map((t) => <StatCard key={t.label} label={`Total ${t.label}`} value={t.value} />)}</div>}
        {!r?.rows.length ? <div className="card"><EmptyState title="No data for this report and period" /></div> : <DataTable clientSide data={r.rows} columns={columns} limit={20} />}</div>}
    </div>
  );
}
