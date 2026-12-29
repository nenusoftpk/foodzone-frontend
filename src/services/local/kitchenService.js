import { nowIso } from "@/offline/idManager";
import { err, notify, need } from "./common";
import { queueOperation } from "@/offline/outbox";
export async function recomputeOrderStatus(db, orderId) {
  if (orderId == null || orderId === "") return;
  const o = await db.orders.get(orderId);
  if (!o || ["completed", "cancelled", "draft"].includes(o.status)) return;
  const ts = (await db.kitchenTickets.where("orderId").equals(orderId).toArray()).filter((t) => t.status !== "cancelled");
  if (!ts.length) return;
  const items = ts.flatMap((t) => t.items).filter((i) => i.status !== "cancelled");
  let st = "new";
  if (items.every((i) => i.status === "served")) st = "served";
  else if (items.every((i) => ["ready", "served"].includes(i.status))) st = "ready";
  else if (items.some((i) => i.status !== "pending")) st = "preparing";
  if (st !== o.status) await db.orders.put({ ...o, status: st, statusHistory: [...(o.statusHistory || []), { status: st, at: nowIso() }], updatedAt: nowIso() });
}
const ticketStatus = (items) => {
  const live = items.filter((i) => i.status !== "cancelled");
  if (!live.length) return "cancelled";
  if (live.every((i) => i.status === "served")) return "served";
  if (live.every((i) => ["ready", "served"].includes(i.status))) return "ready";
  return live.some((i) => i.status !== "pending") ? "preparing" : "pending";
};
// payload: { ticketId, indexes: number[] | "all", status }
export async function updateKotItems(db, ctx, { ticketId, indexes = "all", status }) {
  need(ctx, "kitchen.update");

  const next = await db.transaction("rw", db.kitchenTickets, db.orders, db.notifications, async () => {
    const t = await db.kitchenTickets.get(ticketId); if (!t) throw err("Kitchen ticket not found.");
    if (!t.orderId) {
      // still update the ticket itself; just skip order-status recompute
      console.warn("Kitchen ticket missing orderId, skipping recompute", ticketId);
    } else {
      await recomputeOrderStatus(db, t.orderId);
    }
    const prev = t.status;
    const items = t.items.map((it, i) => (indexes === "all" || indexes.includes(i)) && it.status !== "cancelled" ? { ...it, status } : it);
    const next = { ...t, items, status: ticketStatus(items), updatedAt: nowIso() };
    await db.kitchenTickets.put(next);
    if (next.status === "ready" && prev !== "ready") await notify(db, ctx.businessId, { title: "Food ready", message: `${next.orderNo}${next.tableName ? " · " + next.tableName : ""} (${next.station}) is ready to serve.`, kind: "success", href: "/orders", key: `ready:${t.id}` });
    await recomputeOrderStatus(db, t.orderId);
    return next;
  });

  await queueOperation(ctx.businessId, "kitchenTickets", "updateKot", ticketId, {
    ticketId,
    indexes,
    status,
  });

  return next;
}
