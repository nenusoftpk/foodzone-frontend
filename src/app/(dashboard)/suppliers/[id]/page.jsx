"use client";
import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, HandCoins } from "lucide-react";
import { useGetQuery, useListQuery, useRunOpMutation } from "@/redux/api/dataApi";
import { PageHeader, Card, KV, Button, LoadingBlock, ErrorState, StatusBadge } from "@/components/common";
import StatCard from "@/components/cards/StatCard";
import DataTable from "@/components/tables/DataTable";
import AppModal from "@/components/modals/AppModal";
import { Field, NumberInput, SelectInput } from "@/components/forms/fields";
import { PAYMENT_METHODS } from "@/constants/paymentMethods";
import { formatMoney } from "@/utils/currency";
import { fmtDate } from "@/utils/dates";
import { usePermission } from "@/hooks/usePermission";
import { errMsg } from "@/utils/apiError";
export default function SupplierDetail() {
  const { id } = useParams(); const { can } = usePermission();
  const { data, isLoading, error } = useGetQuery({ entity: "suppliers", id });
  const { data: ps } = useListQuery({ entity: "purchases", params: { filters: { supplierId: id }, limit: 500, sort: "date" } }, { skip: !can("purchases.view") });
  const [open, setOpen] = useState(false); const [amt, setAmt] = useState(""); const [method, setMethod] = useState("cash"); const [run, { isLoading: saving }] = useRunOpMutation();
  if (isLoading) return <LoadingBlock />; if (error) return <ErrorState message={errMsg(error)} />;
  const s = data.data; const purchases = ps?.data || [];
  const pay = async () => { try { await run({ op: "paySupplier", payload: { supplierId: id, amount: +amt, method } }).unwrap(); toast.success("Supplier payment recorded"); setOpen(false); } catch (e) { toast.error(errMsg(e)); } };
  return (
    <div>
      <Link href="/suppliers" className="mb-2 inline-flex items-center gap-1 text-info"><ArrowLeft size={16} />Suppliers</Link>
      <PageHeader title={s.name} subtitle={`${s.company || ""} ${s.phone}`} actions={can("suppliers.update") && <Button icon={HandCoins} disabled={s.balance <= 0} onClick={() => { setAmt(String(s.balance)); setOpen(true); }}>Pay Supplier</Button>} />
      <div className="mb-4 grid grid-cols-3 gap-3"><StatCard label="Total Purchases" value={formatMoney(s.totalPurchases)} /><StatCard label="Total Paid" value={formatMoney(s.totalPaid)} tone="green" /><StatCard label="Outstanding" value={formatMoney(s.balance)} tone="red" /></div>
      <Card className="mb-4 grid gap-3 p-4 sm:grid-cols-3"><KV k="Address" v={s.address} /><KV k="Supplied items" v={s.items} /><KV k="Status" v={<StatusBadge status={s.status} />} /></Card>
      <h3 className="mb-2 font-semibold">Purchase & payment history</h3>
      <DataTable clientSide limit={10} data={purchases} columns={[{ accessorKey: "number", header: "Purchase" }, { accessorKey: "invoiceNo", header: "Invoice" }, { accessorKey: "date", header: "Date", cell: ({ getValue }) => fmtDate(getValue()) }, { accessorKey: "total", header: "Total", cell: ({ getValue }) => formatMoney(getValue()) }, { accessorKey: "paid", header: "Paid", cell: ({ getValue }) => formatMoney(getValue()) }, { accessorKey: "remaining", header: "Due", cell: ({ getValue }) => formatMoney(getValue()) }]} />
      <AppModal open={open} onClose={() => setOpen(false)} size="sm" title="Pay supplier" footer={<><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button loading={saving} onClick={pay}>Record payment</Button></>}>
        <p className="mb-3 text-[13px] text-muted">Settles existing dues only — no new purchase is created.</p><div className="space-y-3"><Field label="Amount" required><NumberInput value={amt} onChange={(e) => setAmt(e.target.value)} /></Field><Field label="Method"><SelectInput options={PAYMENT_METHODS} value={method} onChange={(e) => setMethod(e.target.value)} /></Field></div>
      </AppModal>
    </div>
  );
}
