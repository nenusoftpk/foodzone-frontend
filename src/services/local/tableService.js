import { getDb } from "@/offline/db";
import { nowIso } from "@/offline/idManager";
import { err, need } from "./common";
import { calcOrderTotals } from "@/utils/calculations";
import { queueOperation } from "@/offline/outbox";
// payload: { tableId, action, status?, waiterId?, toTableId?, withTableId? }
export async function tableAction(ctx, { tableId, action, status, waiterId, toTableId, withTableId }) {
  const db = getDb();

  const result = await db.transaction("rw", [db.diningTables, db.orders, db.employees, db.kitchenTickets, db.settings], async () => {
    const t = await db.diningTables.get(tableId); if (!t) throw err("Table not found.", "NOT_FOUND");
    if (action === "set_status") {
      need(ctx, "tables.update");
      if (["available", "out_of_service", "reserved", "cleaning"].includes(status) && t.currentOrderId) throw err(`Table ${t.name} has an active order. Complete or move the order first.`, "CONFLICT");
      await db.diningTables.put({ ...t, status, updatedAt: nowIso() }); return { ok: true };
    }
    if (action === "assign") {
      need(ctx, "tables.assign"); const w = waiterId ? await db.employees.get(waiterId) : null;
      await db.diningTables.put({ ...t, waiterId: waiterId || null, waiterHistory: [...(t.waiterHistory || []), { waiterId, at: nowIso(), by: ctx.user?.name }], updatedAt: nowIso() });
      if (t.currentOrderId) { const o = await db.orders.get(t.currentOrderId); await db.orders.put({ ...o, waiterId: waiterId || null, waiterName: w?.name || "", updatedAt: nowIso() }); }
      return { ok: true };
    }
    if (action === "move") {
      need(ctx, "tables.transfer"); if (!t.currentOrderId) throw err("This table has no order to move.");
      const to = await db.diningTables.get(toTableId); if (!to || to.status !== "available") throw err("Choose a free (available) table.", "CONFLICT");
      const o = await db.orders.get(t.currentOrderId);
      await db.orders.put({ ...o, tableId: to.id, tableName: to.name, floorId: to.floorId, updatedAt: nowIso() });
      await db.diningTables.put({ ...to, status: "occupied", currentOrderId: o.id, orderStartedAt: t.orderStartedAt, waiterId: t.waiterId });
      await db.diningTables.put({ ...t, status: "cleaning", currentOrderId: null, orderStartedAt: null });
      for (const k of await db.kitchenTickets.where("orderId").equals(o.id).toArray()) await db.kitchenTickets.put({ ...k, tableName: to.name });
      return { ok: true };
    }
    if (action === "merge") {
      need(ctx, "tables.merge"); const other = await db.diningTables.get(withTableId);
      if (!t.currentOrderId || !other?.currentOrderId) throw err("Both tables need an active order to merge.", "CONFLICT");
      const a = await db.orders.get(t.currentOrderId), b = await db.orders.get(other.currentOrderId);
      const s = (await db.settings.where("businessId").equals(ctx.businessId).first()) || {};
      const items = [...a.items, ...b.items.map((l) => ({ ...l, lineId: `${b.id}-${l.lineId}` }))];
      const totals = calcOrderTotals(items, { discountType: a.discountType, discountValue: a.discountValue, taxEnabled: s.taxEnabled, taxRate: s.taxRate, serviceEnabled: s.serviceEnabled, serviceAmount: s.serviceAmount });
      await db.orders.put({ ...a, items, ...totals, paid: (a.paid || 0) + (b.paid || 0), mergedFrom: [...(a.mergedFrom || []), b.orderNo], updatedAt: nowIso() });
      await db.orders.put({ ...b, status: "cancelled", cancelReason: `Merged into ${a.orderNo}`, items: [], subtotal: 0, discount: 0, tax: 0, service: 0, total: 0, paid: 0, updatedAt: nowIso() });
      for (const k of await db.kitchenTickets.where("orderId").equals(b.id).toArray()) await db.kitchenTickets.put({ ...k, orderId: a.id, orderNo: a.orderNo });
      await db.diningTables.put({ ...other, status: "cleaning", currentOrderId: null, orderStartedAt: null });
      return { ok: true };
    }
    throw err("Unknown table action.");
  });

  await queueOperation(ctx.businessId, "tables", "tableAction", tableId, {
    tableId,
    action,
    status,
    waiterId,
    toTableId,
    withTableId,
  });

  return result;
}
