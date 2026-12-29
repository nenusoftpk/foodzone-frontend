import { getDb } from "@/offline/db";
import { uid, nowIso } from "@/offline/idManager";
import { err, stamp, need, nextNo, getSettings, notify } from "./common";
import { recomputeOrderStatus } from "./kitchenService";
import { calcOrderTotals } from "@/utils/calculations";
import { derivePaymentStatus, remainingOf } from "@/utils/orderHelpers";
import { sameDay } from "@/utils/dates";
import { hasPermission, hasAnyPermission } from "@/utils/permissions";
import { cleanPhone } from "@/utils/validation";
import { queueOperation } from "@/offline/outbox";

const MOBILE = /^(\+92|0092|92|0)?3\d{9}$/;
const hist = (o, status, extra = {}) => [...(o.statusHistory || []), { status, at: nowIso(), ...extra }];
const STORES = (db) => [db.orders, db.diningTables, db.kitchenTickets, db.meta, db.customers, db.settings, db.menuItems, db.notifications, db.payments, db.employees, db.floors];

export async function saveOrder(ctx, { cart, sendKot }) {
  const db = getDb(), bid = ctx.businessId; need(ctx, "pos.create");

  const order = await db.transaction("rw", STORES(db), async () => {
    const s = (await getSettings(db, bid)) || {};
    if (!cart.items?.length) throw err("Add at least one item to the order.", "VALIDATION_ERROR");
    const type = cart.type;
    const cust = cart.customer || {};
    if (type === "delivery") {
      if (!cust.name?.trim() || !cust.phone?.trim() || !cust.address?.trim()) throw err("Delivery orders need customer name, mobile number and address.", "VALIDATION_ERROR");
      if (!MOBILE.test(cleanPhone(cust.phone))) throw err("Enter a valid Pakistani mobile number.", "VALIDATION_ERROR");
    }
    let order = cart.orderId ? await db.orders.get(cart.orderId) : null;
    if (order && ["completed", "cancelled"].includes(order.status)) throw err("This order is already closed.", "CONFLICT");
    let table = null, floor = null;
    if (type === "dine_in") {
      if (!cart.tableId) throw err("Select a table for a dine-in order.", "VALIDATION_ERROR");
      table = await db.diningTables.get(cart.tableId); if (!table) throw err("Table not found.");
      if (table.status === "out_of_service") throw err(`Table ${table.name} is out of service.`, "CONFLICT");
      if (table.currentOrderId && table.currentOrderId !== order?.id) throw err(`Table ${table.name} already has an active order. Open it instead.`, "CONFLICT");
      floor = await db.floors.get(table.floorId);
    }
    const menu = await db.menuItems.bulkGet(cart.items.map((l) => l.itemId));
    const lines = cart.items.map((l, i) => {
      const m = menu[i]; if (!m) throw err(`"${l.name}" no longer exists.`);
      const prev = order?.items.find((x) => x.lineId === l.lineId);
      if (!prev && (!m.available || !m.active)) throw err(`${m.name} is currently unavailable.`, "CONFLICT");
      let price = m.price, cost = m.cost, variant = null;
      if (m.variants?.length) { const v = m.variants.find((x) => x.name === l.variant) || m.variants[0]; price = v.price; cost = v.cost; variant = v.name; }
      // Historical snapshot: existing lines keep the price/cost they were sold at.
      if (prev) { price = prev.price; cost = prev.cost; }
      const addons = prev ? prev.addons : (l.addons || []).map((a) => m.addons?.find((x) => x.name === a.name)).filter(Boolean).map((a) => ({ name: a.name, price: a.price, cost: a.cost }));
      return { lineId: l.lineId || uid(), itemId: m.id, name: m.name + (variant ? ` (${variant})` : ""), variant, qty: Math.max(1, Math.floor(l.qty)), price, cost, addons, note: l.note || "", station: m.station, sentQty: prev?.sentQty || 0 };
    });
    if (cart.discountValue > 0 && !hasPermission(ctx.user, "pos.discount")) throw err("You do not have permission to give discounts.", "FORBIDDEN");
    const delivery = type === "delivery" ? Math.max(0, Number(cart.deliveryCharge) || 0) : 0;
    const totals = calcOrderTotals(lines, { discountType: cart.discountType, discountValue: cart.discountValue, taxEnabled: s.taxEnabled, taxRate: s.taxRate, serviceEnabled: s.serviceEnabled, serviceAmount: s.serviceAmount, delivery });
    let customerId = cust.id || null;
    if (!customerId && cust.phone && MOBILE.test(cleanPhone(cust.phone))) {
      const existing = (await db.customers.where("businessId").equals(bid).toArray()).find((c) => cleanPhone(c.phone) === cleanPhone(cust.phone));
      if (existing) customerId = existing.id;
      else if (cust.name?.trim()) { const c = stamp(ctx, { name: cust.name.trim(), phone: cust.phone.trim(), address: cust.address || "", area: cust.area || "", creditLimit: 0, status: "active", addresses: [] }); await db.customers.add(c); customerId = c.id; }
    }
    const waiter = cart.waiterId ? await db.employees.get(cart.waiterId) : null;
    const rider = cart.riderId ? await db.employees.get(cart.riderId) : null;
    const base = {
      type, floorId: floor?.id || null, floorName: floor?.name || "", tableId: table?.id || null, tableName: table?.name || "", guests: cart.guests || 0,
      customerId, customerName: cust.name || "", customerPhone: cust.phone || "", address: cust.address || "", area: cust.area || "", landmark: cust.landmark || "",
      waiterId: waiter?.id || null, waiterName: waiter?.name || ctx.user?.name || "", riderId: rider?.id || null, riderName: rider?.name || "",
      pickupTime: cart.pickupTime || "", discountType: cart.discountType || "amount", discountValue: cart.discountValue || 0, notes: cart.notes || "",
      items: lines, ...totals,
    };
    const isNew = !order;
    if (isNew) order = stamp(ctx, { orderNo: await nextNo(db, bid, "orders", "ORD-", 1001), status: sendKot ? "new" : "draft", paid: 0, refunded: 0, paymentStatus: "unpaid", deliveryStatus: type === "delivery" ? (rider ? "assigned" : "new") : null, cashierName: ctx.user?.name || "", statusHistory: [{ status: sendKot ? "new" : "draft", at: nowIso(), by: ctx.user?.name }] });
    else if (type === "delivery" && rider && order.deliveryStatus === "new") base.deliveryStatus = "assigned";
    order = { ...order, ...base, updatedAt: nowIso() };
    if (sendKot) {
      const groups = {};
      for (const l of order.items) if (l.qty > l.sentQty) (groups[l.station] ||= []).push(l);
      const hadKot = order.items.some((l) => l.sentQty > 0);
      for (const [station, ls] of Object.entries(groups)) {
        await db.kitchenTickets.add(stamp(ctx, { kotNo: await nextNo(db, bid, "kot", "KOT-", 101), orderId: order.id, orderNo: order.orderNo, tableName: order.tableName, orderType: type, station, isAddition: hadKot, status: "pending", items: ls.map((l) => ({ lineId: l.lineId, name: l.name, qty: l.qty - l.sentQty, note: l.note, status: "pending" })) }));
      }
      order.items = order.items.map((l) => ({ ...l, sentQty: l.qty }));
      if (order.status === "draft") order.status = "new";
      else if (Object.keys(groups).length && ["ready", "served"].includes(order.status)) order.status = "preparing";
    }
    await db.orders.put(order);
    if (table) await db.diningTables.put({ ...table, status: "occupied", currentOrderId: order.id, orderStartedAt: table.currentOrderId === order.id ? table.orderStartedAt : nowIso(), waiterId: order.waiterId || table.waiterId, updatedAt: nowIso() });
    if (isNew && sendKot) await notify(db, bid, { title: "New order", message: `${order.orderNo} · ${type === "dine_in" ? "Table " + order.tableName : type === "delivery" ? "Delivery" : "Takeaway"}`, kind: "info", href: `/orders/${order.id}` });
    if (sendKot) await recomputeOrderStatus(db, order.id);
    return await db.orders.get(order.id);
  });

  await queueOperation(bid, "orders", "saveOrder", order.id, {
    cart,
    sendKot: !!sendKot,
  });

  return order;
}

export async function addPayment(ctx, { orderId, payments, byRider = false }) {
  const db = getDb(), bid = ctx.businessId;
  if (!hasAnyPermission(ctx.user, ["pos.view", "delivery.update", "orders.update"])) need(ctx, "pos.view");

  const next = await db.transaction("rw", [db.orders, db.payments, db.customers, db.settings], async () => {
    const o = await db.orders.get(orderId); if (!o || o.businessId !== bid) throw err("Order not found.", "NOT_FOUND");
    if (o.status === "cancelled") throw err("Cannot take payment on a cancelled order.", "CONFLICT");
    const lines = (payments || []).filter((p) => Number(p.amount) > 0);
    if (!lines.length) throw err("Enter a payment amount.", "VALIDATION_ERROR");
    const total = lines.reduce((s, p) => s + Math.round(p.amount), 0);
    if (total > remainingOf(o)) throw err(`Invalid payment amount: only ${remainingOf(o)} is outstanding.`, "VALIDATION_ERROR");
    const type = sameDay(o.createdAt, new Date()) ? "sale" : "balance";
    for (const p of lines) await db.payments.add(stamp(ctx, { orderId: o.id, orderNo: o.orderNo, customerId: o.customerId, method: p.method, amount: Math.round(p.amount), reference: p.reference || "", type, location: byRider ? "rider" : "register", receivedBy: ctx.user?.name }));
    const next = { ...o, paid: o.paid + total, updatedAt: nowIso() };
    if (byRider) next.riderCollected = (o.riderCollected || 0) + lines.filter((p) => p.method === "cash").reduce((s, p) => s + Math.round(p.amount), 0);
    next.paymentStatus = derivePaymentStatus(next);
    await db.orders.put(next);
    return next;
  });

  await queueOperation(bid, "orders", "addPayment", orderId, {
    orderId,
    payments,
    byRider,
  });

  return next;
}

export async function completeOrder(ctx, { orderId }) {
  const db = getDb(), bid = ctx.businessId;
  need(ctx, "pos.completeOrder");

  const done = await db.transaction("rw", [db.orders, db.diningTables, db.kitchenTickets, db.customers, db.settings, db.payments, db.notifications], async () => {
    const o = await db.orders.get(orderId); if (!o || o.businessId !== bid) throw err("Order not found.", "NOT_FOUND");
    if (o.status === "completed") throw err("Order is already completed.", "CONFLICT");
    const s = (await getSettings(db, bid)) || {};
    const rem = remainingOf(o);
    if (rem > 0) {
      if (s.allowCredit === false) throw err("Credit sales are disabled in Settings. Collect the full payment.", "VALIDATION_ERROR");
      if (!o.customerId) throw err("Select a customer to save an unpaid (credit) order.", "VALIDATION_ERROR");
      const c = await db.customers.get(o.customerId);
      if (c?.creditLimit > 0) {
        const os = (await db.orders.where("businessId").equals(bid).toArray()).filter((x) => x.customerId === c.id && x.status === "completed");
        const bal = os.reduce((a, x) => a + remainingOf(x), 0);
        if (bal + rem > c.creditLimit) throw err(`Credit limit exceeded (limit ${c.creditLimit}, outstanding ${bal}).`, "VALIDATION_ERROR");
      }
    }
    const done = {
      ...o,
      status: "completed",
      completedAt: nowIso(),
      deliveryStatus: o.type === "delivery" ? (o.deliveryStatus === "failed" ? "failed" : "delivered") : o.deliveryStatus,
      statusHistory: hist(o, "completed", { by: ctx.user?.name }),
      updatedAt: nowIso(),
    };
    await db.orders.put(done);
    for (const t of await db.kitchenTickets.where("orderId").equals(o.id).toArray()) {
      if (!["served", "cancelled"].includes(t.status)) {
        await db.kitchenTickets.put({
          ...t,
          status: "served",
          items: t.items.map((i) => (i.status === "cancelled" ? i : { ...i, status: "served" })),
        });
      }
    }
    if (o.tableId) {
      const t = await db.diningTables.get(o.tableId);
      if (t?.currentOrderId === o.id) {
        await db.diningTables.put({
          ...t,
          status: "cleaning",
          currentOrderId: null,
          orderStartedAt: null,
          updatedAt: nowIso(),
        });
      }
    }
    return done;
  });

  await queueOperation(bid, "orders", "completeOrder", orderId, { orderId });

  return done;
}

export async function cancelOrder(ctx, { orderId, reason }) {
  const db = getDb();
  need(ctx, "orders.cancel");
  if (!reason?.trim()) throw err("A cancellation reason is required.", "VALIDATION_ERROR");

  const next = await db.transaction("rw", [db.orders, db.diningTables, db.kitchenTickets], async () => {
    const o = await db.orders.get(orderId); if (!o) throw err("Order not found.", "NOT_FOUND");
    if (o.status === "completed") throw err("Completed orders cannot be cancelled. Use a refund instead.", "CONFLICT");
    if (o.status === "cancelled") throw err("Already cancelled.", "CONFLICT");
    const next = {
      ...o,
      status: "cancelled",
      cancelReason: reason.trim(),
      cancelledBy: ctx.user?.name,
      cancelledAt: nowIso(),
      statusHistory: hist(o, "cancelled", { by: ctx.user?.name, reason }),
      updatedAt: nowIso(),
    };
    await db.orders.put(next);
    for (const t of await db.kitchenTickets.where("orderId").equals(o.id).toArray()) {
      await db.kitchenTickets.put({
        ...t,
        status: "cancelled",
        items: t.items.map((i) => ({ ...i, status: "cancelled" })),
      });
    }
    if (o.tableId) {
      const t = await db.diningTables.get(o.tableId);
      if (t?.currentOrderId === o.id) {
        await db.diningTables.put({
          ...t,
          status: "available",
          currentOrderId: null,
          orderStartedAt: null,
        });
      }
    }
    return next;
  });

  await queueOperation(ctx.businessId, "orders", "cancelOrder", orderId, {
    orderId,
    reason,
  });

  return next;
}

export async function refundOrder(ctx, { orderId, amount, reason, method = "cash" }) {
  const db = getDb();
  need(ctx, "orders.refund");
  amount = Math.round(amount);
  if (!reason?.trim()) throw err("A refund reason is required.", "VALIDATION_ERROR");

  const next = await db.transaction("rw", [db.orders, db.payments], async () => {
    const o = await db.orders.get(orderId); if (!o) throw err("Order not found.", "NOT_FOUND");
    const refundable = (o.paid || 0) - (o.refunded || 0);
    if (!(amount > 0) || amount > refundable) throw err(`Refund must be between 1 and ${refundable}.`, "VALIDATION_ERROR");
    await db.payments.add(stamp(ctx, {
      orderId: o.id,
      orderNo: o.orderNo,
      customerId: o.customerId,
      method,
      amount,
      type: "refund",
      location: "register",
      reference: reason,
    }));
    const next = {
      ...o,
      refunded: (o.refunded || 0) + amount,
      refunds: [...(o.refunds || []), { amount, reason, method, at: nowIso(), by: ctx.user?.name }],
      updatedAt: nowIso(),
    };
    next.paymentStatus = derivePaymentStatus(next);
    await db.orders.put(next);
    return next;
  });

  await queueOperation(ctx.businessId, "orders", "refundOrder", orderId, {
    orderId,
    amount,
    reason,
    method,
  });

  return next;
}
