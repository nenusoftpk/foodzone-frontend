"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Bike, ChefHat, PackageCheck, Navigation, CheckCircle2, Wallet, Eye } from "lucide-react";
import Link from "next/link";
import { useListQuery, useRunOpMutation } from "@/redux/api/dataApi";
import { PageHeader, StatusBadge, Button, IconButton } from "@/components/common";
import StatCard from "@/components/cards/StatCard";
import DataTable from "@/components/tables/DataTable";
import AppModal from "@/components/modals/AppModal";
import PaymentModal from "@/components/modals/PaymentModal";
import { FilterPopover, DateFilter } from "@/components/filters/Filters";
import { Field, NumberInput, SelectInput, TextInput } from "@/components/forms/fields";
import { useTableState } from "@/hooks/useTableState";
import { useDateFilters } from "@/hooks/useDateFilters";
import { usePermission } from "@/hooks/usePermission";
import { formatMoney } from "@/utils/currency";
import { fmtDateTime } from "@/utils/dates";
import { errMsg } from "@/utils/apiError";
const ST = ["new", "preparing", "ready", "assigned", "on_the_way", "delivered", "failed", "returned", "cancelled"].map((v) => ({ value: v, label: v.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) }));
export default function DeliveryPage() {
  const { can, user } = usePermission(); const ts = useTableState(); const df = useDateFilters("all"); const [run, { isLoading }] = useRunOpMutation();
  const riderOnly = user?.designation === "Delivery Rider";
  const { data, isLoading: loading, error } = useListQuery({ entity: "orders", params: { search: ts.debounced, searchFields: ["orderNo", "customerName", "area", "riderName"], page: ts.page, limit: ts.limit, sort: ts.sort.key, order: ts.sort.dir, filters: { type: "delivery", ...ts.filters, ...(riderOnly ? { riderId: user.id } : {}) }, dateField: "createdAt", ...df.range } });
  const { data: all } = useListQuery({ entity: "orders", params: { limit: 1000, filters: { type: "delivery" } } });
  const { data: em } = useListQuery({ entity: "employees", params: { limit: 200, filters: { designation: "Delivery Rider" } } });
  const [sel, setSel] = useState(null); const [f, setF] = useState({}); const [pay, setPay] = useState(null);
  const rows = all?.data || []; const c = (...s) => rows.filter((o) => s.includes(o.deliveryStatus)).length; const held = rows.reduce((s, o) => s + ((o.riderCollected || 0) - (o.riderHandedOver || 0)), 0);
  const call = async (payload, msg, op = "updateDelivery") => { try { await run({ op, payload }).unwrap(); toast.success(msg); setSel(null); setPay(null); } catch (e) { toast.error(errMsg(e)); } };
  const cols = [
    { accessorKey: "orderNo", header: "Order", cell: ({ row }) => <Link className="font-semibold text-info" href={`/orders/${row.original.id}`}>{row.original.orderNo}</Link> }, { accessorKey: "customerName", header: "Customer" }, { accessorKey: "customerPhone", header: "Mobile" }, { accessorKey: "address", header: "Address", cell: ({ row }) => `${row.original.address || ""} ${row.original.landmark || ""}` }, { accessorKey: "area", header: "Area" }, { accessorKey: "riderName", header: "Rider", cell: ({ getValue }) => getValue() || "—" },
    { accessorKey: "delivery", header: "Charges", cell: ({ getValue }) => formatMoney(getValue()) }, { accessorKey: "total", header: "Total", cell: ({ getValue }) => formatMoney(getValue()) }, { accessorKey: "remaining", header: "Remaining", cell: ({ getValue }) => formatMoney(getValue()) }, { accessorKey: "paymentStatus", header: "Payment", cell: ({ getValue }) => <StatusBadge status={getValue()} /> },
    { id: "rc", header: "Rider cash", cell: ({ row }) => { const h = (row.original.riderCollected || 0) - (row.original.riderHandedOver || 0); return h > 0 ? <span className="font-semibold text-orange-700">{formatMoney(h)} held</span> : "—"; } },
    { accessorKey: "deliveryStatus", header: "Status", cell: ({ getValue }) => <StatusBadge status={getValue()} /> }, { accessorKey: "dispatchedAt", header: "Dispatched", cell: ({ getValue }) => (getValue() ? fmtDateTime(getValue()) : "—") }, { accessorKey: "deliveredAt", header: "Delivered", cell: ({ getValue }) => (getValue() ? fmtDateTime(getValue()) : "—") },
    { id: "a", header: "Actions", cell: ({ row }) => <IconButton icon={Eye} label="Manage delivery" onClick={() => { setSel(row.original); setF({ riderId: row.original.riderId || "", status: "", reason: "", handover: String((row.original.riderCollected || 0) - (row.original.riderHandedOver || 0)) }); }} /> },
  ];
  const o = sel; const held1 = o ? (o.riderCollected || 0) - (o.riderHandedOver || 0) : 0;
  return (
    <div>
      <PageHeader title="Delivery" subtitle="Manage home delivery from order to doorstep." />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6"><StatCard label="Total Deliveries" value={rows.length} icon={Bike} /><StatCard label="Preparing" value={c("new", "preparing")} icon={ChefHat} tone="orange" /><StatCard label="Ready / Assigned" value={c("ready", "assigned")} icon={PackageCheck} tone="purple" /><StatCard label="On the Way" value={c("on_the_way")} icon={Navigation} tone="teal" /><StatCard label="Delivered" value={c("delivered")} icon={CheckCircle2} tone="green" /><StatCard label="Pending Rider Cash" value={formatMoney(held)} icon={Wallet} tone="red" /></div>
      <DataTable columns={cols} data={data?.data} loading={loading} error={error && errMsg(error)} total={data?.pagination?.total} page={ts.page} limit={ts.limit} onPage={ts.setPage} onLimit={ts.setLimit} sort={ts.sort} onSort={ts.setSort} search={ts.search} onSearch={ts.setSearch}
        toolbar={<><DateFilter state={df.state} setState={df.setState} /><FilterPopover filters={ts.filters} setFilters={ts.setFilters} fields={[{ name: "deliveryStatus", label: "Delivery status", options: ST }, { name: "riderId", label: "Rider", options: (em?.data || []).map((r) => ({ value: r.id, label: r.name })) }]} /></>} />
      <AppModal open={!!sel && !pay} onClose={() => setSel(null)} size="sm" title={`Delivery — ${o?.orderNo}`}>
        {o && <div className="space-y-4">
          {can("delivery.assign") && <div className="flex items-end gap-2"><Field label="Rider" className="flex-1"><SelectInput placeholder="Unassigned" options={(em?.data || []).map((r) => ({ value: r.id, label: r.name }))} value={f.riderId} onChange={(e) => setF({ ...f, riderId: e.target.value })} /></Field><Button loading={isLoading} onClick={() => call({ orderId: o.id, riderId: f.riderId }, "Rider assigned")}>Assign</Button></div>}
          <div className="flex items-end gap-2"><Field label="Update status" className="flex-1"><SelectInput placeholder="Select…" options={ST.filter((s) => ["preparing", "ready", "assigned", "on_the_way", "delivered", "failed", "returned", "cancelled"].includes(s.value))} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} /></Field><Button disabled={!f.status} loading={isLoading} onClick={() => call({ orderId: o.id, status: f.status, reason: f.reason }, "Status updated")}>Update</Button></div>
          {["failed", "returned", "cancelled"].includes(f.status) && <Field label="Reason (required)"><TextInput value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>}
          {o.remaining > 0 && can("delivery.update") && <Button variant="outline" className="w-full" onClick={() => setPay(o)}>Collect cash on delivery (rider)</Button>}
          {held1 > 0 && <div className="rounded-lg bg-orange-50 p-3"><p className="mb-2 text-[13px]">Rider holds <b>{formatMoney(held1)}</b>. Handover moves cash to the register — it is not a new sale.</p><div className="flex gap-2"><NumberInput value={f.handover} onChange={(e) => setF({ ...f, handover: e.target.value })} /><Button loading={isLoading} onClick={() => call({ orderId: o.id, amount: +f.handover }, "Rider cash handed over", "riderHandover")}>Handover</Button></div></div>}
        </div>}
      </AppModal>
      {pay && <PaymentModal open onClose={() => setPay(null)} total={pay.total} paid={pay.paid} loading={isLoading} title="Cash collected by rider" onSubmit={(payments) => call({ orderId: pay.id, payments, byRider: true }, "Collected by rider", "addPayment")} />}
    </div>
  );
}
