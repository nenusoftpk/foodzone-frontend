"use client";
import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import AppModal from "./AppModal";
import { Button } from "@/components/common";
import { Field, NumberInput, SelectInput, TextInput } from "@/components/forms/fields";
import { PAYMENT_METHODS } from "@/constants/paymentMethods";
import { formatMoney } from "@/utils/currency";
// Records payment information only. No real gateway. Supports split payments and cash change.
export default function PaymentModal({ open, onClose, total, paid = 0, onSubmit, loading, title = "Receive payment" }) {
  const remaining = Math.max(0, total - paid);
  const [rows, setRows] = useState([{ method: "cash", amount: "", reference: "", tendered: "" }]);
  useEffect(() => { if (open) setRows([{ method: "cash", amount: String(remaining), reference: "", tendered: "" }]); }, [open, remaining]);
  const set = (i, p) => setRows(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const sum = rows.reduce((s, r) => s + (+r.amount || 0), 0); const left = remaining - sum;
  const change = rows.reduce((s, r) => s + (r.method === "cash" && +r.tendered > +r.amount ? +r.tendered - +r.amount : 0), 0);
  const err = sum > remaining ? "Payments exceed the outstanding amount." : sum <= 0 ? "Enter an amount." : "";
  return (
    <AppModal open={open} onClose={onClose} title={title} size="sm" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={loading} disabled={!!err} onClick={() => onSubmit(rows.filter((r) => +r.amount > 0).map((r) => ({ method: r.method, amount: +r.amount, reference: r.reference })), change)}>Save payment</Button></>}>
      <div className="mb-3 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-center text-[13px]"><div><div className="text-muted">Order total</div><b>{formatMoney(total)}</b></div><div><div className="text-muted">Paid before</div><b>{formatMoney(paid)}</b></div><div><div className="text-muted">Remaining</div><b className="text-danger">{formatMoney(remaining)}</b></div></div>
      <div className="space-y-3">{rows.map((r, i) => (
        <div key={i} className="rounded-lg border border-border p-3"><div className="grid grid-cols-2 gap-2">
          <Field label="Method"><SelectInput options={PAYMENT_METHODS} value={r.method} onChange={(e) => set(i, { method: e.target.value })} /></Field>
          <Field label="Amount"><NumberInput value={r.amount} onChange={(e) => set(i, { amount: e.target.value })} /></Field>
          {r.method === "cash" ? <Field label="Cash received" className="col-span-2"><NumberInput value={r.tendered} onChange={(e) => set(i, { tendered: e.target.value })} /></Field> : <Field label="Reference" className="col-span-2"><TextInput value={r.reference} onChange={(e) => set(i, { reference: e.target.value })} /></Field>}
        </div>{rows.length > 1 && <button type="button" className="mt-2 flex items-center gap-1 text-[12px] text-danger" onClick={() => setRows(rows.filter((_, j) => j !== i))}><X size={14} />Remove</button>}</div>))}
        <Button variant="outline" icon={Plus} onClick={() => setRows([...rows, { method: "easypaisa", amount: left > 0 ? String(left) : "", reference: "", tendered: "" }])}>Split payment</Button></div>
      <div className="mt-3 space-y-1 text-[13px]">{change > 0 && <div className="font-semibold text-success">Change to return: {formatMoney(change)}</div>}<div>After this payment: <b>{left > 0 ? `${formatMoney(left)} remaining` : "fully paid"}</b></div>{err && <div className="text-danger">{err}</div>}</div>
    </AppModal>
  );
}
