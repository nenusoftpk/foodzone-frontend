"use client";
import { useState } from "react";
import { Printer, FileDown, Plus, X } from "lucide-react";
import AppModal from "@/components/modals/AppModal";
import { Button } from "@/components/common";
import { SelectInput } from "@/components/forms/fields";
import BillPrint from "./BillPrint";
import { usePrint } from "@/hooks/usePrint";
import { lineTotal } from "@/utils/calculations";
export default function PrintPreviewModal({ open, onClose, order, settings, payments, onNew, kind = "bill" }) {
  const { ref, print } = usePrint(); const [width, setWidth] = useState("");
  if (!order) return null;
  const pdf = async () => {
    const { jsPDF } = await import("jspdf"); const doc = new jsPDF({ unit: "mm", format: [80, 40 + order.items.length * 7 + 40] }); let y = 8;
    const line = (t, r) => { doc.text(String(t), 4, y); if (r != null) doc.text(String(r), 76, y, { align: "right" }); y += 5; };
    doc.setFontSize(10); doc.text(settings?.name || "Restaurant", 40, y, { align: "center" }); y += 6; doc.setFontSize(8);
    line(`${order.orderNo} · ${new Date(order.createdAt).toLocaleString("en-GB", { timeZone: "Asia/Karachi" })}`);
    order.items.forEach((l) => line(`${l.qty} x ${l.name}`.slice(0, 34), kind === "kot" ? null : `Rs.${lineTotal(l)}`));
    if (kind !== "kot") { y += 2; line("Subtotal", `Rs.${order.subtotal}`); if (order.discount) line("Discount", `-Rs.${order.discount}`); if (order.tax) line("Tax", `Rs.${order.tax}`); if (order.delivery) line("Delivery", `Rs.${order.delivery}`); line("TOTAL", `Rs.${order.total}`); line("Paid", `Rs.${order.paid}`); line("Remaining", `Rs.${Math.max(0, order.total - order.paid)}`); }
    doc.save(`${order.orderNo}-${kind}.pdf`);
  };
  return (
    <AppModal open={open} onClose={onClose} size="md" title={kind === "kot" ? "Print KOT" : kind === "slip" ? "Order slip" : "Print bill"}
      footer={<><div className="mr-auto w-32"><SelectInput value={width || settings?.receiptWidth || "80mm"} onChange={(e) => setWidth(e.target.value)} options={[{ value: "58mm", label: "58mm" }, { value: "80mm", label: "80mm" }, { value: "a4", label: "A4" }]} /></div>
        <Button icon={Printer} onClick={() => print()}>Print</Button><Button variant="outline" icon={FileDown} onClick={pdf}>Download PDF</Button>{onNew && <Button variant="outline" icon={Plus} onClick={onNew}>New Order</Button>}<Button variant="outline" icon={X} onClick={onClose}>Close</Button></>}>
      <div className="overflow-x-auto rounded-lg bg-slate-100 p-3"><BillPrint ref={ref} order={order} settings={settings || {}} payments={payments} width={width || undefined} kind={kind} /></div>
      <p className="mt-2 text-[12px] text-muted">Uses the browser print dialog. Silent thermal printing needs printer integration (not included).</p>
    </AppModal>
  );
}
