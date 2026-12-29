"use client";
import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Printer, CreditCard, Ban, Undo2 } from "lucide-react";
import { useGetQuery, useListQuery } from "@/redux/api/dataApi";
import { PageHeader, Card, KV, Button, StatusBadge, LoadingBlock, ErrorState } from "@/components/common";
import OrderActionHost from "@/features/orders/OrderActionHost";
import { usePermission } from "@/hooks/usePermission";
import { typeLabel } from "@/constants/statuses";
import { methodLabel } from "@/constants/paymentMethods";
import { formatMoney } from "@/utils/currency";
import { fmtDateTime } from "@/utils/dates";
import { lineTotal } from "@/utils/calculations";
import { errMsg } from "@/utils/apiError";
export default function OrderDetail() {
  const { id } = useParams(); const { can } = usePermission(); const [action, setAction] = useState(null);
  const { data, isLoading, error } = useGetQuery({ entity: "orders", id });
  const { data: pays } = useListQuery({ entity: "payments", params: { filters: { orderId: id }, limit: 100, sort: "createdAt", order: "asc" } });
  const { data: kots } = useListQuery({ entity: "kitchenTickets", params: { filters: { orderId: id }, limit: 100, sort: "createdAt", order: "asc" } });
  if (isLoading) return <LoadingBlock />; if (error) return <ErrorState message={errMsg(error)} />;
  const o = data.data; const open = ["draft", "new", "preparing", "ready", "served"].includes(o.status); const showCost = can("menuItems.viewCost");
  return (
    <div>
      <Link href="/orders" className="mb-2 inline-flex items-center gap-1 text-info"><ArrowLeft size={16} />Orders</Link>
      <PageHeader title={o.orderNo} subtitle={`${typeLabel(o.type)} · ${fmtDateTime(o.createdAt)}`} actions={<><StatusBadge status={o.status} /><StatusBadge status={o.paymentStatus} />
        {o.status !== "cancelled" && o.remaining > 0 && <Button icon={CreditCard} onClick={() => setAction({ type: "pay", order: o })}>Receive Payment</Button>}
        {can("orders.print") && <Button variant="outline" icon={Printer} onClick={() => setAction({ type: "bill", order: o })}>Print Bill</Button>}
        {open && can("orders.cancel") && <Button variant="outline" icon={Ban} onClick={() => setAction({ type: "cancel", order: o })}>Cancel</Button>}
        {o.paid - (o.refunded || 0) > 0 && can("orders.refund") && <Button variant="outline" icon={Undo2} onClick={() => setAction({ type: "refund", order: o })}>Refund</Button>}</>} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="grid gap-3 p-4 sm:grid-cols-2 lg:col-span-2"><KV k="Customer" v={o.customerName || "Walk-in"} /><KV k="Mobile" v={o.customerPhone} /><KV k="Floor / Table" v={o.tableName ? `${o.floorName} · ${o.tableName}` : "—"} /><KV k="Waiter / Cashier" v={`${o.waiterName || "—"} / ${o.cashierName || "—"}`} />{o.type === "delivery" && <><KV k="Delivery address" v={`${o.address} ${o.area || ""}`} /><KV k="Rider / Status" v={`${o.riderName || "Unassigned"} · ${o.deliveryStatus}`} /></>}{o.cancelReason && <KV k="Cancellation reason" v={o.cancelReason} />}</Card>
        <Card className="space-y-1 p-4 text-[13px]">{[["Subtotal", o.subtotal], ["Discount", -o.discount], ["Tax", o.tax], ["Service", o.service], ["Delivery", o.delivery]].map(([k, v]) => <div key={k} className="flex justify-between"><span className="text-muted">{k}</span>{formatMoney(v)}</div>)}<div className="flex justify-between border-t border-border pt-1 text-[16px] font-bold"><span>Total</span>{formatMoney(o.total)}</div><div className="flex justify-between"><span>Paid</span>{formatMoney(o.paid)}</div><div className="flex justify-between font-semibold text-danger"><span>Remaining</span>{formatMoney(o.remaining)}</div>{o.refunded > 0 && <div className="flex justify-between"><span>Refunded</span>{formatMoney(o.refunded)}</div>}</Card>
      </div>
      <h3 className="mb-2 mt-5 font-semibold">Items (historical prices)</h3>
      <Card className="overflow-x-auto"><table className="w-full min-w-max"><thead><tr><th className="th">Item</th><th className="th">Qty</th><th className="th">Selling price</th>{showCost && <th className="th">Est. purchase</th>}<th className="th">Total</th></tr></thead><tbody>{o.items.map((l) => <tr key={l.lineId}><td className="td">{l.name}{l.addons?.length > 0 && <div className="text-[12px] text-muted">+ {l.addons.map((a) => a.name).join(", ")}</div>}{l.note && <div className="text-[12px] text-orange-700">{l.note}</div>}</td><td className="td">{l.qty}</td><td className="td">{formatMoney(l.price)}</td>{showCost && <td className="td">{formatMoney(l.cost)}</td>}<td className="td">{formatMoney(lineTotal(l))}</td></tr>)}</tbody></table></Card>
      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <Card className="p-4"><h4 className="mb-2 font-semibold">Payment history</h4>{(pays?.data || []).length ? pays.data.map((p) => <div key={p.id} className="flex justify-between border-b border-border py-1 text-[13px]"><span>{fmtDateTime(p.createdAt)} · {methodLabel(p.method)}{p.type === "refund" ? " (refund)" : ""}</span><b>{formatMoney(p.amount)}</b></div>) : <p className="text-muted">No payments yet.</p>}</Card>
        <Card className="p-4"><h4 className="mb-2 font-semibold">Kitchen tickets</h4>{(kots?.data || []).length ? kots.data.map((k) => <div key={k.id} className="border-b border-border py-1 text-[13px]"><b>{k.kotNo}</b> · {k.station} {k.isAddition && "(additional)"} <StatusBadge status={k.status} /></div>) : <p className="text-muted">No tickets sent.</p>}</Card>
        <Card className="p-4"><h4 className="mb-2 font-semibold">Status history</h4>{(o.statusHistory || []).map((h, i) => <div key={i} className="py-0.5 text-[13px]"><StatusBadge status={h.status} /> <span className="text-muted">{fmtDateTime(h.at)} {h.by && `· ${h.by}`}</span></div>)}{(o.refunds || []).map((r, i) => <div key={i} className="text-[13px] text-danger">Refund {formatMoney(r.amount)} — {r.reason}</div>)}</Card>
      </div>
      <OrderActionHost action={action} onClose={() => setAction(null)} />
    </div>
  );
}
