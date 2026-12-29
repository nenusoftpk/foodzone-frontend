"use client";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowUpDown, Boxes, CheckCircle2, AlertTriangle, XCircle, Timer } from "lucide-react";
import CrudPage from "@/features/crud/CrudPage";
import { StatusBadge, Button } from "@/components/common";
import AppModal from "@/components/modals/AppModal";
import { Field, NumberInput, SelectInput, TextInput } from "@/components/forms/fields";
import { useRunOpMutation } from "@/redux/api/dataApi";
import { usePermission } from "@/hooks/usePermission";
import { errMsg } from "@/utils/apiError";
const UNITS = ["kg", "gram", "litre", "ml", "piece", "packet", "box"].map((u) => ({ value: u, label: u }));
const OPS = [["add", "Add Stock"], ["use", "Record Usage"], ["waste", "Record Waste"], ["damaged", "Damaged Stock"], ["expired", "Expired Stock"], ["adjust", "Adjust Stock (set to)"]].map(([value, label]) => ({ value, label }));
const fields = [
  { name: "name", label: "Item name", required: true }, { name: "category", label: "Category", required: true, default: "General" }, { name: "unit", label: "Unit", type: "select", options: UNITS, required: true, default: "kg" },
  { name: "openingStock", label: "Opening stock", type: "number", min: 0, default: 0, required: true }, { name: "currentStock", label: "Current stock", type: "number", min: 0, default: 0, required: true }, { name: "minStock", label: "Minimum stock", type: "number", min: 0, default: 0, required: true },
  { name: "purchasePrice", label: "Purchase price (per unit)", type: "number", min: 0, default: 0 }, { name: "supplierId", label: "Supplier", optionsFrom: { entity: "suppliers" } }, { name: "expiry", label: "Expiry date", type: "date" }, { name: "notes", label: "Notes", type: "textarea" },
];
const columns = [{ accessorKey: "name", header: "Item" }, { accessorKey: "category", header: "Category" }, { accessorKey: "currentStock", header: "Stock", cell: ({ row }) => `${row.original.currentStock} ${row.original.unit}` }, { accessorKey: "minStock", header: "Minimum" }, { accessorKey: "supplierName", header: "Supplier" }, { accessorKey: "expiry", header: "Expiry" }, { accessorKey: "stockStatus", header: "Status", cell: ({ getValue }) => <StatusBadge status={getValue()} text={{ in_stock: "In Stock", low: "Low Stock", out: "Out of Stock" }[getValue()]} /> }];
export default function Page() {
  const { can } = usePermission(); const [item, setItem] = useState(null); const [f, setF] = useState({ op: "add", qty: "", reason: "" }); const [run, { isLoading }] = useRunOpMutation();
  const submit = async () => { try { await run({ op: "stockOp", payload: { itemId: item.id, op: f.op, qty: +f.qty, reason: f.reason } }).unwrap(); toast.success("Stock updated"); setItem(null); } catch (e) { toast.error(errMsg(e)); } };
  return (<>
    <CrudPage title="Inventory" subtitle="Optional raw-material stock. Estimated item profit does not depend on it." entity="inventory" module="inventory" singular="inventory item" addLabel="Add Item" fields={fields} columns={columns} searchFields={["name", "category"]} defaultSort={{ key: "name", dir: "asc" }}
      filterFields={[{ name: "stockStatus", label: "Stock status", options: [{ value: "in_stock", label: "In stock" }, { value: "low", label: "Low" }, { value: "out", label: "Out of stock" }] }]}
      rowActions={(r) => (can("inventory.update") ? [{ label: "Stock operation", icon: ArrowUpDown, onClick: () => { setItem(r); setF({ op: "add", qty: "", reason: "" }); } }] : [])}
      cards={(s) => [{ label: "Total Items", value: s.total ?? 0, icon: Boxes, tone: "blue" }, { label: "In Stock", value: s.inStock ?? 0, icon: CheckCircle2, tone: "green" }, { label: "Low Stock", value: s.low ?? 0, icon: AlertTriangle, tone: "orange" }, { label: "Out of Stock", value: s.out ?? 0, icon: XCircle, tone: "red" }, { label: "Expiring Soon", value: s.expiring ?? 0, icon: Timer, tone: "purple" }]} />
    <AppModal open={!!item} onClose={() => setItem(null)} size="sm" title={`Stock — ${item?.name}`} footer={<><Button variant="outline" onClick={() => setItem(null)}>Cancel</Button><Button loading={isLoading} onClick={submit}>Save</Button></>}>
      <p className="mb-3 text-[13px] text-muted">Current stock: {item?.currentStock} {item?.unit}</p>
      <div className="space-y-3"><Field label="Operation"><SelectInput options={OPS} value={f.op} onChange={(e) => setF({ ...f, op: e.target.value })} /></Field><Field label={f.op === "adjust" ? "New quantity" : "Quantity"} required><NumberInput value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} /></Field><Field label="Reason" required={!["add", "use"].includes(f.op)}><TextInput value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field></div>
    </AppModal>
  </>);
}
