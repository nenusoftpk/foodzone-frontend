import { getDb } from "@/offline/db";
import { nowIso } from "@/offline/idManager";
import { err, stamp, need } from "./common";
import { queueOperation } from "@/offline/outbox";
import { derivePaymentStatus, remainingOf } from "@/utils/orderHelpers";
// Allocates a customer's later payment against their oldest unpaid completed orders. Creates no sales.
export async function receiveCustomerPayment(ctx, { customerId, amount, method, reference, date, notes }) {
  const db = getDb(), bid = ctx.businessId;
  need(ctx, "customers.receivePayment");
  amount = Math.round(amount);

  const result = await db.transaction("rw", [db.orders, db.payments, db.customers], async () => {
    const c = await db.customers.get(customerId); if (!c) throw err("Customer not found.", "NOT_FOUND");
    const unpaid = (await db.orders.where("businessId").equals(bid).toArray()).filter((o) => o.customerId === customerId && o.status === "completed" && remainingOf(o) > 0).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const outstanding = unpaid.reduce((s, o) => s + remainingOf(o), 0);
    if (!(amount > 0) || amount > outstanding) throw err(`Payment must be between 1 and the outstanding balance (${outstanding}).`, "VALIDATION_ERROR");
    let left = amount; const receipts = [];
    for (const o of unpaid) {
      if (left <= 0) break;
      const pay = Math.min(left, remainingOf(o));
      const p = stamp(ctx, { orderId: o.id, orderNo: o.orderNo, customerId, method, amount: pay, type: "balance", location: "register", reference: reference || "", notes: notes || "", createdAt: date || nowIso(), receivedBy: ctx.user?.name });
      await db.payments.add(p); receipts.push(p);
      const next = { ...o, paid: o.paid + pay, updatedAt: nowIso() };
      next.paymentStatus = derivePaymentStatus(next);
      await db.orders.put(next);
      left -= pay;
    }
    return { receipts, amount };
  });

  await queueOperation(bid, "customers", "receiveCustomerPayment", customerId, {
    customerId,
    amount,
    method,
    reference,
    date,
    notes,
  });

  return result;
}
