"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { dataApi, useQueryOpQuery, useRunOpMutation } from "@/redux/api/dataApi";
import { useDispatch } from "react-redux";
import AppModal from "@/components/modals/AppModal";
import PaymentModal from "@/components/modals/PaymentModal";
import PrintPreviewModal from "@/components/printing/PrintPreviewModal";
import { Button } from "@/components/common";
import { Field, NumberInput, SelectInput, TextArea } from "@/components/forms/fields";
import { PAYMENT_METHODS } from "@/constants/paymentMethods";
import { formatMoney } from "@/utils/currency";
import { errMsg } from "@/utils/apiError";
// action: { type: "pay" | "cancel" | "refund" | "bill" | "kot", order } | null
export default function OrderActionHost({ action, onClose }) {
  const d = useDispatch(); const [run, { isLoading }] = useRunOpMutation(); const settings = useQueryOpQuery({ op: "getSettings", payload: {} }).data?.data || {};
  const [reason, setReason] = useState(""); const [amount, setAmount] = useState(""); const [method, setMethod] = useState("cash"); const [pays, setPays] = useState([]);
  const o = action?.order;
  useEffect(() => { setReason(""); setAmount(o ? String((o.paid || 0) - (o.refunded || 0)) : ""); if (o && action.type === "bill") d(dataApi.endpoints.list.initiate({ entity: "payments", params: { filters: { orderId: o.id }, limit: 100 } }, { forceRefetch: true })).unwrap().then((r) => setPays(r.data.data)); }, [action]); // eslint-disable-line
  const go = async (op, payload, msg) => { try { await run({ op, payload }).unwrap(); toast.success(msg); onClose(); } catch (e) { toast.error(errMsg(e)); } };
  if (!action) return null;
  if (action.type === "pay") return <PaymentModal open onClose={onClose} total={o.total} paid={o.paid} loading={isLoading} onSubmit={(payments) => go("addPayment", { orderId: o.id, payments }, "Payment received successfully")} />;
  if (action.type === "bill" || action.type === "kot") return <PrintPreviewModal open onClose={onClose} order={o} payments={pays} settings={settings} kind={action.type} />;
  if (action.type === "cancel") return <AppModal open onClose={onClose} size="sm" title={`Cancel ${o.orderNo}`} footer={<><Button variant="outline" onClick={onClose}>Keep order</Button><Button variant="danger" loading={isLoading} onClick={() => go("cancelOrder", { orderId: o.id, reason }, "Order cancelled")}>Cancel order</Button></>}><Field label="Cancellation reason" required><TextArea value={reason} onChange={(e) => setReason(e.target.value)} /></Field></AppModal>;
  if (action.type === "refund") return <AppModal open onClose={onClose} size="sm" title={`Refund ${o.orderNo}`} footer={<><Button variant="outline" onClick={onClose}>Close</Button><Button variant="danger" loading={isLoading} onClick={() => go("refundOrder", { orderId: o.id, amount: +amount, reason, method }, "Refund recorded")}>Refund</Button></>}><p className="mb-3 text-[13px] text-muted">Refundable: {formatMoney((o.paid || 0) - (o.refunded || 0))}</p><div className="space-y-3"><Field label="Amount" required><NumberInput value={amount} onChange={(e) => setAmount(e.target.value)} /></Field><Field label="Paid back via"><SelectInput options={PAYMENT_METHODS} value={method} onChange={(e) => setMethod(e.target.value)} /></Field><Field label="Reason" required><TextArea value={reason} onChange={(e) => setReason(e.target.value)} /></Field></div></AppModal>;
  return null;
}
