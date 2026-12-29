"use client";
import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, HandCoins } from "lucide-react";
import { useGetQuery, useListQuery, useRunOpMutation } from "@/redux/api/dataApi";
import { PageHeader, Card, KV, Button, StatusBadge, LoadingBlock, ErrorState, Tabs } from "@/components/common";
import StatCard from "@/components/cards/StatCard";
import DataTable from "@/components/tables/DataTable";
import AppModal from "@/components/modals/AppModal";
import { Field, NumberInput, SelectInput, TextInput } from "@/components/forms/fields";
import { PAYMENT_METHODS, methodLabel } from "@/constants/paymentMethods";
import { formatMoney } from "@/utils/currency";
import { fmtDateTime, toDateInput, combine } from "@/utils/dates";
import { usePermission } from "@/hooks/usePermission";
import { errMsg } from "@/utils/apiError";
export default function CustomerDetail() {
  const { id } = useParams(); const { can } = usePermission();
  const { data, isLoading, error } = useGetQuery({ entity: "customers", id });
  const { data: os } = useListQuery({ entity: "orders", params: { filters: { customerId: id }, limit: 500 } });
  const { data: ps } = useListQuery({ entity: "payments", params: { filters: { customerId: id }, limit: 500 } }, { skip: !can("customers.view") });
  const [tab, setTab] = useState("orders"); const [open, setOpen] = useState(false); const [run, { isLoading: saving }] = useRunOpMutation();
  const [f, setF] = useState({ amount: "", method: "cash", date: toDateInput(), reference: "", notes: "" });
  if (isLoading) return <LoadingBlock />; if (error) return <ErrorState message={errMsg(error)} />;
  const c = data.data; const orders = os?.data || []; const pays = ps?.data || [];
  const ledger = [...orders.filter((o) => o.status === "completed").map((o) => ({ id: "o" + o.id, date: o.createdAt, type: "Bill", ref: o.orderNo, debit: o.total, credit: 0 })), ...pays.map((p) => ({ id: "p" + p.id, date: p.createdAt, type: p.type === "refund" ? "Refund" : "Payment", ref: `${p.orderNo} (${methodLabel(p.method)})`, debit: p.type === "refund" ? p.amount : 0, credit: p.type === "refund" ? 0 : p.amount }))].sort((a, b) => a.date.localeCompare(b.date));
  let bal = 0; const ledgerRows = ledger.map((l) => ({ ...l, balance: (bal += l.debit - l.credit) })).reverse();
  const receive = async () => { try { await run({ op: "receiveCustomerPayment", payload: { customerId: id, amount: +f.amount, method: f.method, reference: f.reference, notes: f.notes, date: new Date(combine(f.date, "12:00")).toISOString() } }).unwrap(); toast.success("Payment received successfully"); setOpen(false); setF({ ...f, amount: "" }); } catch (e) { toast.error(errMsg(e)); } };
  const money = (k) => ({ accessorKey: k, header: k[0].toUpperCase() + k.slice(1), cell: ({ getValue }) => formatMoney(getValue()) });
  return (
    <div>
      <Link href="/customers" className="mb-2 inline-flex items-center gap-1 text-info"><ArrowLeft size={16} />Customers</Link>
      <PageHeader title={c.name} subtitle={`${c.phone} · ${c.area || "—"}`} actions={can("customers.receivePayment") && <Button icon={HandCoins} disabled={c.balance <= 0} onClick={() => { setF({ ...f, amount: String(c.balance) }); setOpen(true); }}>Receive Payment</Button>} />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4"><StatCard label="Total Orders" value={c.totalOrders} /><StatCard label="Total Purchases" value={formatMoney(c.totalPurchases)} tone="green" /><StatCard label="Total Paid" value={formatMoney(c.totalPaid)} tone="teal" /><StatCard label="Outstanding" value={formatMoney(c.balance)} tone="red" /></div>
      <Card className="mb-4 grid gap-3 p-4 sm:grid-cols-3"><KV k="Address" v={c.address} /><KV k="Credit limit" v={c.creditLimit ? formatMoney(c.creditLimit) : "No limit"} /><KV k="Status" v={<StatusBadge status={c.status} />} /></Card>
      <Tabs value={tab} onChange={setTab} tabs={[{ value: "orders", label: "Order History" }, { value: "payments", label: "Payments & Refunds" }, { value: "ledger", label: "Ledger" }]} />
      {tab === "orders" && <DataTable clientSide data={orders} limit={10} columns={[{ accessorKey: "orderNo", header: "Order", cell: ({ row }) => <Link className="text-info" href={`/orders/${row.original.id}`}>{row.original.orderNo}</Link> }, { accessorKey: "createdAt", header: "Date", cell: ({ getValue }) => fmtDateTime(getValue()) }, money("total"), money("paid"), { accessorKey: "remaining", header: "Remaining", cell: ({ getValue }) => formatMoney(getValue()) }, { accessorKey: "status", header: "Status", cell: ({ getValue }) => <StatusBadge status={getValue()} /> }]} />}
      {tab === "payments" && <DataTable clientSide data={pays} limit={10} columns={[{ accessorKey: "createdAt", header: "Date", cell: ({ getValue }) => fmtDateTime(getValue()) }, { accessorKey: "orderNo", header: "Order" }, { accessorKey: "method", header: "Method", cell: ({ getValue }) => methodLabel(getValue()) }, { accessorKey: "type", header: "Type", cell: ({ getValue }) => <StatusBadge status={getValue() === "refund" ? "refunded" : getValue() === "balance" ? "partial" : "paid"} text={getValue()} /> }, money("amount")]} />}
      {tab === "ledger" && <DataTable clientSide data={ledgerRows} limit={20} columns={[{ accessorKey: "date", header: "Date", cell: ({ getValue }) => fmtDateTime(getValue()) }, { accessorKey: "type", header: "Entry" }, { accessorKey: "ref", header: "Reference" }, { accessorKey: "debit", header: "Debit", cell: ({ getValue }) => (getValue() ? formatMoney(getValue()) : "") }, { accessorKey: "credit", header: "Credit", cell: ({ getValue }) => (getValue() ? formatMoney(getValue()) : "") }, { accessorKey: "balance", header: "Balance", cell: ({ getValue }) => formatMoney(getValue()) }]} />}
      <AppModal open={open} onClose={() => setOpen(false)} size="sm" title="Receive customer payment" footer={<><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button loading={saving} onClick={receive}>Receive</Button></>}>
        <p className="mb-3 rounded-lg bg-slate-50 p-3 text-[13px]">Outstanding balance: <b>{formatMoney(c.balance)}</b>. Payment is applied to the oldest unpaid bills. It does not create new sales or profit.</p>
        <div className="space-y-3"><Field label="Amount" required><NumberInput value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field><Field label="Payment method"><SelectInput options={PAYMENT_METHODS} value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })} /></Field><Field label="Payment date"><TextInput type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field><Field label="Reference"><TextInput value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field></div>
      </AppModal>
    </div>
  );
}
