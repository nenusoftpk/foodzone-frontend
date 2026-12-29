import { getDb } from "@/offline/db";
import { nowIso } from "@/offline/idManager";
import { err, stamp, need } from "./common";
import { queueOperation } from "@/offline/outbox";
export async function updateDelivery(ctx, { orderId, riderId, status, reason, deliveryCharge }) {
  const db = getDb();
  need(ctx, riderId !== undefined ? "delivery.assign" : "delivery.update");
  const o = await db.orders.get(orderId); if (!o || o.type !== "delivery") throw err("Delivery order not found.", "NOT_FOUND");
  const patch = { updatedAt: nowIso() };
  if (riderId !== undefined) {
    const r = riderId ? await db.employees.get(riderId) : null;
    patch.riderId = riderId || null;
    patch.riderName = r?.name || "";
    if (riderId && o.deliveryStatus === "new") patch.deliveryStatus = "assigned";
  }
  if (status) {
    if (["failed", "returned", "cancelled"].includes(status) && !reason?.trim()) throw err("A reason is required for failed, returned or cancelled deliveries.", "VALIDATION_ERROR");
    patch.deliveryStatus = status;
    patch.deliveryReason = reason || "";
    if (status === "on_the_way") patch.dispatchedAt = nowIso();
    if (status === "delivered") patch.deliveredAt = nowIso();
  }
  await db.orders.put({ ...o, ...patch });

  await queueOperation(ctx.businessId, "orders", "updateDelivery", orderId, {
    orderId,
    riderId,
    status,
    reason,
    deliveryCharge,
  });

  return { ok: true };
}
// Moves cash the rider is holding into the register. Creates NO sale and NO customer payment.
export async function riderHandover(ctx, { orderId, amount }) {
  const db = getDb();
  need(ctx, "delivery.update");
  amount = Math.round(amount);

  const result = await db.transaction("rw", [db.orders, db.cashMovements], async () => {
    const o = await db.orders.get(orderId);
    const held = (o?.riderCollected || 0) - (o?.riderHandedOver || 0);
    if (!(amount > 0) || amount > held) throw err(`Handover must be between 1 and the cash held by the rider (${held}).`, "VALIDATION_ERROR");
    await db.cashMovements.add(stamp(ctx, { type: "handover", amount, orderId, orderNo: o.orderNo, riderName: o.riderName, receivedBy: ctx.user?.name, note: "Rider cash handover" }));
    await db.orders.put({ ...o, riderHandedOver: (o.riderHandedOver || 0) + amount, handovers: [...(o.handovers || []), { amount, at: nowIso(), receivedBy: ctx.user?.name }] });
    return { ok: true };
  });

  await queueOperation(ctx.businessId, "orders", "riderHandover", orderId, {
    orderId,
    amount,
  });

  return result;
}
export async function cashMovement(ctx, { type, amount, note }) {
  const db = getDb();
  need(ctx, "cashCollection.create");
  amount = Math.round(amount);
  if (!["add", "remove"].includes(type) || !(amount > 0) || !note?.trim()) throw err("Enter an amount and a reason.", "VALIDATION_ERROR");
  await db.cashMovements.add(stamp(ctx, { type, amount, note }));

  await queueOperation(ctx.businessId, "cashMovements", "cashMovement", null, {
    type,
    amount,
    note,
  });

  return { ok: true };
}
