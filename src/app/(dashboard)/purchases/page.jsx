"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, X } from "lucide-react";
import { useListQuery, useRunOpMutation } from "@/redux/api/dataApi";
import { PageHeader, Button } from "@/components/common";
import StatCard from "@/components/cards/StatCard";
import DataTable from "@/components/tables/DataTable";
import AppModal from "@/components/modals/AppModal";
import { Field, NumberInput, SelectInput, TextInput } from "@/components/forms/fields";
import { PAYMENT_METHODS } from "@/constants/paymentMethods";
import { useTableState } from "@/hooks/useTableState";
import { usePermission } from "@/hooks/usePermission";
import { formatMoney } from "@/utils/currency";
import { fmtDate, toDateInput, combine } from "@/utils/dates";
import { errMsg } from "@/utils/apiError";
export default function Page() {
  const ts = useTableState({ sort: "date" }); const { can } = usePermission();
  const { data, isLoading, error } = useListQuery({ entity: "purchases", params: { search: ts.debounced, searchFields: ["number", "invoiceNo", "supplierName"], page: ts.page, limit: ts.limit, sort: ts.sort.key, order: ts.sort.dir } });
  const { data: sups } = useListQuery({ entity: "suppliers", params: { limit: 500 } }); const { data: inv } = useListQuery({ entity: "inventory", params: { limit: 500 } });
  const [open, setOpen] = useState(false); const [run, { isLoading: saving }] = useRunOpMutation();
  const blank = { supplierId: "", invoiceNo: "", date: toDateInput(), paid: "", method: "cash", notes: "", lines: [{ itemId: "", qty: "", unitPrice: "" }] }; const [f, setF] = useState(blank);
  const total = f.lines.reduce((s, l) => s + (+l.qty || 0) * (+l.unitPrice || 0), 0); const sm = data?.summary || {};
  const setLine = (i, p) => setF({ ...f, lines: f.lines.map((l, j) => (j === i ? { ...l, ...p } : l)) });
  const save = async () => { try { const lines = f.lines.filter((l) => l.itemId).map((l) => ({ itemId: l.itemId, name: inv.data.find((x) => x.id === l.itemId)?.name, qty: +l.qty, unitPrice: +l.unitPrice })); if (lines.some((l) => !(l.qty > 0) || !(l.unitPrice >= 0))) throw new Error("Enter quantity and price for every line."); await run({ op: "createPurchase", payload: { supplierId: f.supplierId, invoiceNo: f.invoiceNo, date: new Date(combine(f.date, "12:00")).toISOString(), lines, paid: +f.paid || 0, method: f.method, notes: f.notes } }).unwrap(); toast.success("Purchase saved, stock updated"); setOpen(false); setF(blank); } catch (e) { toast.error(errMsg(e)); } };
  return (
    <div>
      <PageHeader title="Purchases" subtitle="Receive stock from suppliers. Stock increases once per purchase." actions={can("purchases.create") && <Button icon={Plus} onClick={() => setOpen(true)}>New Purchase</Button>} />
      <div className="mb-4 grid grid-cols-3 gap-3"><StatCard label="Total Purchases" value={formatMoney(sm.total)} /><StatCard label="Paid" value={formatMoney(sm.paid)} tone="green" /><StatCard label="Due" value={formatMoney(sm.due)} tone="red" /></div>
      <DataTable data={data?.data} loading={isLoading} error={error && errMsg(error)} total={data?.pagination?.total} page={ts.page} limit={ts.limit} onPage={ts.setPage} onLimit={ts.setLimit} sort={ts.sort} onSort={ts.setSort} search={ts.search} onSearch={ts.setSearch}
        columns={[{ accessorKey: "number", header: "Purchase" }, { accessorKey: "date", header: "Date", cell: ({ getValue }) => fmtDate(getValue()) }, { accessorKey: "supplierName", header: "Supplier" }, { accessorKey: "invoiceNo", header: "Invoice" }, { accessorKey: "total", header: "Total", cell: ({ getValue }) => formatMoney(getValue()) }, { accessorKey: "paid", header: "Paid", cell: ({ getValue }) => formatMoney(getValue()) }, { accessorKey: "remaining", header: "Due", cell: ({ getValue }) => formatMoney(getValue()) }]} />
      <AppModal open={open} onClose={() => setOpen(false)} size="lg" title="New purchase" footer={<><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button loading={saving} onClick={save}>Save purchase</Button></>}>
        <div className="grid gap-3 sm:grid-cols-3"><Field label="Supplier" required><SelectInput placeholder="Select…" options={(sups?.data || []).map((s) => ({ value: s.id, label: s.name }))} value={f.supplierId} onChange={(e) => setF({ ...f, supplierId: e.target.value })} /></Field><Field label="Invoice number"><TextInput value={f.invoiceNo} onChange={(e) => setF({ ...f, invoiceNo: e.target.value })} /></Field><Field label="Purchase date"><TextInput type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field></div>
        <div className="mt-4 space-y-2">{f.lines.map((l, i) => <div key={i} className="grid grid-cols-[1fr_80px_90px_auto] items-end gap-2"><Field label={i === 0 ? "Inventory item" : undefined}><SelectInput placeholder="Select…" options={(inv?.data || []).map((x) => ({ value: x.id, label: `${x.name} (${x.unit})` }))} value={l.itemId} onChange={(e) => setLine(i, { itemId: e.target.value, unitPrice: inv.data.find((x) => x.id === e.target.value)?.purchasePrice || "" })} /></Field><Field label={i === 0 ? "Qty" : undefined}><NumberInput value={l.qty} onChange={(e) => setLine(i, { qty: e.target.value })} /></Field><Field label={i === 0 ? "Unit price" : undefined}><NumberInput value={l.unitPrice} onChange={(e) => setLine(i, { unitPrice: e.target.value })} /></Field><button type="button" aria-label="Remove line" className="mb-2" onClick={() => setF({ ...f, lines: f.lines.filter((_, j) => j !== i) })}><X size={16} /></button></div>)}
          <Button variant="outline" icon={Plus} onClick={() => setF({ ...f, lines: [...f.lines, { itemId: "", qty: "", unitPrice: "" }] })}>Add line</Button></div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3"><Field label="Total"><TextInput readOnly value={formatMoney(total)} /></Field><Field label="Paid now (Rs.)" hint="Leave empty for a credit purchase"><NumberInput value={f.paid} onChange={(e) => setF({ ...f, paid: e.target.value })} /></Field><Field label="Payment method"><SelectInput options={PAYMENT_METHODS} value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })} /></Field></div>
        <p className="mt-2 text-[13px] text-muted">Remaining: {formatMoney(total - (+f.paid || 0))}. Stock purchases are tracked separately from operating expenses.</p>
      </AppModal>
    </div>
  );
}
