"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDispatch } from "react-redux";
import { ClipboardList, Activity, CheckCircle2, XCircle, Wallet, Eye, ShoppingCart, CreditCard, Printer, Ban, Undo2 } from "lucide-react";
import { dataApi, useListQuery } from "@/redux/api/dataApi";
import { loadOrder } from "@/redux/slices/posSlice";
import { PageHeader, StatusBadge, IconButton } from "@/components/common";
import StatCard from "@/components/cards/StatCard";
import DataTable from "@/components/tables/DataTable";
import { DateFilter, FilterPopover } from "@/components/filters/Filters";
import OrderActionHost from "@/features/orders/OrderActionHost";
import { useTableState } from "@/hooks/useTableState";
import { useDateFilters } from "@/hooks/useDateFilters";
import { usePermission } from "@/hooks/usePermission";
import { ORDER_STATUSES, PAYMENT_STATUSES, ORDER_TYPES, typeLabel, label } from "@/constants/statuses";
import { formatMoney } from "@/utils/currency";
import { fmtDateTime } from "@/utils/dates";
import { errMsg } from "@/utils/apiError";
const opt = (a) => a.map((v) => ({ value: v, label: label(v) }));
export default function OrdersPage() {
  const ts = useTableState(); const df = useDateFilters("today"); const { can } = usePermission(); const d = useDispatch(); const router = useRouter(); const [action, setAction] = useState(null);
  const { data: fl } = useListQuery({ entity: "floors", params: { limit: 100 } });
  const params = { search: ts.debounced, searchFields: ["orderNo", "customerName", "tableName", "waiterName", "customerPhone"], page: ts.page, limit: ts.limit, sort: ts.sort.key, order: ts.sort.dir, filters: { ...ts.filters, ...(ts.filters.status ? {} : {}) }, dateField: "createdAt", ...df.range };
  const { data, isLoading, error, refetch } = useListQuery({ entity: "orders", params });
  const s = data?.summary || {};
  const openPos = async (id) => { const r = await d(dataApi.endpoints.get.initiate({ entity: "orders", id }, { forceRefetch: true })).unwrap(); d(loadOrder(r.data)); router.push("/pos"); };
  const cols = [
    { accessorKey: "orderNo", header: "Order #", cell: ({ row }) => <Link className="font-semibold text-info" href={`/orders/${row.original.id}`}>{row.original.orderNo}</Link> },
    { accessorKey: "createdAt", header: "Date & Time", cell: ({ getValue }) => fmtDateTime(getValue()) }, { accessorKey: "type", header: "Type", cell: ({ getValue }) => typeLabel(getValue()) },
    { accessorKey: "customerName", header: "Customer", cell: ({ getValue }) => getValue() || "Walk-in" }, { accessorKey: "floorName", header: "Floor" }, { accessorKey: "tableName", header: "Table" }, { accessorKey: "waiterName", header: "Employee" },
    { accessorKey: "total", header: "Total", cell: ({ getValue }) => formatMoney(getValue()) }, { accessorKey: "paid", header: "Paid", cell: ({ getValue }) => formatMoney(getValue()) }, { accessorKey: "remaining", header: "Remaining", cell: ({ getValue }) => formatMoney(getValue()) },
    { accessorKey: "status", header: "Status", cell: ({ getValue }) => <StatusBadge status={getValue()} /> }, { accessorKey: "paymentStatus", header: "Payment", cell: ({ getValue }) => <StatusBadge status={getValue()} /> },
    { id: "a", header: "Actions", cell: ({ row }) => { const o = row.original; const open = ["draft", "new", "preparing", "ready", "served"].includes(o.status); return (
      <div className="flex">
        <Link href={`/orders/${o.id}`} aria-label="View" title="View" className="grid h-9 w-9 place-items-center rounded-lg hover:bg-slate-100"><Eye size={17} /></Link>
        {open && can("pos.view") && <IconButton icon={ShoppingCart} label="Open in POS" onClick={() => openPos(o.id).catch((e) => alert(errMsg(e)))} />}
        {o.status !== "cancelled" && o.remaining > 0 && can("pos.view") && <IconButton icon={CreditCard} label="Receive payment" onClick={() => setAction({ type: "pay", order: o })} />}
        {can("orders.print") && <IconButton icon={Printer} label="Print bill" onClick={() => setAction({ type: "bill", order: o })} />}
        {can("orders.print") && open && <IconButton icon={Printer} label="Print KOT" className="text-info" onClick={() => setAction({ type: "kot", order: o })} />}
        {open && can("orders.cancel") && <IconButton icon={Ban} label="Cancel" className="text-danger" onClick={() => setAction({ type: "cancel", order: o })} />}
        {o.paid - (o.refunded || 0) > 0 && can("orders.refund") && <IconButton icon={Undo2} label="Refund" className="text-danger" onClick={() => setAction({ type: "refund", order: o })} />}
      </div>); } },
  ];
  return (
    <div>
      <PageHeader title="Orders" subtitle="Find and manage every order." />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5"><StatCard label="Total Orders" value={s.total ?? 0} icon={ClipboardList} /><StatCard label="Active Orders" value={s.active ?? 0} icon={Activity} tone="orange" /><StatCard label="Completed" value={s.completed ?? 0} icon={CheckCircle2} tone="green" /><StatCard label="Cancelled" value={s.cancelled ?? 0} icon={XCircle} tone="red" /><StatCard label="Unpaid" value={s.unpaid ?? 0} icon={Wallet} tone="purple" /></div>
      <DataTable columns={cols} data={data?.data} loading={isLoading} error={error && errMsg(error)} onRetry={refetch} total={data?.pagination?.total} page={ts.page} limit={ts.limit} onPage={ts.setPage} onLimit={ts.setLimit} sort={ts.sort} onSort={ts.setSort} search={ts.search} onSearch={ts.setSearch} searchPlaceholder="Search order, customer, table…"
        toolbar={<><DateFilter state={df.state} setState={df.setState} /><FilterPopover filters={ts.filters} setFilters={ts.setFilters} fields={[{ name: "type", label: "Order type", options: ORDER_TYPES }, { name: "status", label: "Order status", options: opt(ORDER_STATUSES) }, { name: "paymentStatus", label: "Payment status", options: opt(PAYMENT_STATUSES) }, { name: "floorId", label: "Floor", options: (fl?.data || []).map((f) => ({ value: f.id, label: f.name })) }]} /></>} />
      <OrderActionHost action={action} onClose={() => setAction(null)} />
    </div>
  );
}
