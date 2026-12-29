"use client";
import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, Printer, FileDown, FileSpreadsheet, Undo2 } from "lucide-react";
import { useGetQuery, useRunOpMutation } from "@/redux/api/dataApi";
import { PageHeader, Card, Button, StatusBadge, LoadingBlock, ErrorState } from "@/components/common";
import AppModal from "@/components/modals/AppModal";
import { Field, TextInput } from "@/components/forms/fields";
import { methodLabel } from "@/constants/paymentMethods";
import { usePermission } from "@/hooks/usePermission";
import { formatMoney } from "@/utils/currency";
import { fmtDateTime } from "@/utils/dates";
import { exportExcel, exportPDF } from "@/utils/exportHelpers";
import { errMsg } from "@/utils/apiError";
export default function CollectionDetail() {
  const { id } = useParams(); const { can } = usePermission(); const { data, isLoading, error } = useGetQuery({ entity: "cashCollections", id }); const [run, { isLoading: busy }] = useRunOpMutation(); const [rev, setRev] = useState(null);
  if (isLoading) return <LoadingBlock />; if (error) return <ErrorState message={errMsg(error)} />;
  const c = data.data;
  const rows = [["Opening cash", c.openingCash], ["Total sales", c.totalSales], ["Food sales", c.foodSales], ["Estimated item cost", c.estimatedItemCost], ["Discounts", c.discounts], ["Refunds", c.refunds], ["Delivery income", c.deliveryIncome], ["Other income", c.otherIncome], ["Cash received", c.cashReceived], ...Object.entries(c.onlinePayments || {}).map(([m, a]) => [`${methodLabel(m)} received`, a]), ["Previous customer balances received", c.prevBalancesReceived], ["Current period unpaid sales", c.periodUnpaidSales], ["Total customer outstanding", c.outstandingTotal], ["Cash expenses", c.cashExpenses], ["Online expenses", c.onlineExpenses], ["Operating expenses", c.operatingExpenses], ["Estimated gross profit", c.estimatedGrossProfit], ["Estimated net profit", c.estimatedNetProfit], ["Cash with riders", c.cashWithRiders], ["Expected cash", c.expectedCash], ["Actual counted cash", c.countedCash], ["Difference", c.difference], ["Collected", c.collected], ["Remaining register cash", c.remainingCash]].filter(([, v]) => v !== null && v !== undefined);
  const cols = [{ header: "Item", key: "k" }, { header: "Amount", key: "v" }]; const data2 = rows.map(([k, v]) => ({ k, v }));
  return (
    <div>
      <Link href="/income-expenses/cash-collection" className="mb-2 inline-flex items-center gap-1 text-info"><ArrowLeft size={16} />Cash Collection</Link>
      <PageHeader title={c.number} subtitle={`${fmtDateTime(c.createdAt)} · ${c.shift || "—"} · by ${c.collectedBy}`} actions={<><StatusBadge status={c.status} /><Button variant="outline" icon={Printer} onClick={() => window.print()}>Print</Button><Button variant="outline" icon={FileDown} onClick={() => exportPDF(c.number, cols, data2, `Cash Collection ${c.number}`)}>PDF</Button><Button variant="outline" icon={FileSpreadsheet} onClick={() => exportExcel(c.number, cols, data2)}>Excel</Button>{c.status === "finalized" && can("cashCollection.create") && <Button variant="danger" icon={Undo2} onClick={() => setRev("")}>Approved Reversal</Button>}</>} />
      <Card className="print-area p-4"><p className="mb-2 text-[12px] text-muted">Immutable snapshot. Period {fmtDateTime(c.periodStart)} → {fmtDateTime(c.periodEnd)}. Later payments, price changes or new orders never change these figures.</p>{rows.map(([k, v]) => <div key={k} className="flex justify-between border-b border-border py-1.5"><span>{k}</span><b>{formatMoney(v)}</b></div>)}{c.differenceReason && <p className="mt-2">Difference reason: {c.differenceReason}</p>}{c.notes && <p>Notes: {c.notes}</p>}{c.reversal && <p className="mt-2 font-semibold text-danger">Reversed by {c.reversal.by}: {c.reversal.reason}</p>}<p className="mt-2 text-[12px] text-muted">Included: {c.refs?.orders?.length || 0} completed orders, {c.refs?.payments || 0} payments, {c.refs?.expenses || 0} expenses.</p></Card>
      <AppModal open={rev !== null} onClose={() => setRev(null)} size="sm" title="Approved reversal" footer={<><Button variant="outline" onClick={() => setRev(null)}>Cancel</Button><Button variant="danger" loading={busy} onClick={async () => { try { await run({ op: "reverseCollection", payload: { id, reason: rev } }).unwrap(); toast.success("Collection reversed"); setRev(null); } catch (e) { toast.error(errMsg(e)); } }}>Reverse</Button></>}><Field label="Reason" required><TextInput value={rev || ""} onChange={(e) => setRev(e.target.value)} /></Field></AppModal>
    </div>
  );
}
