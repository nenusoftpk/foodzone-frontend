import { getDb } from "@/offline/db";
import { queueOperation } from "@/offline/outbox";
import { hashPassword } from "@/offline/offlineAuth";
import { err, stamp, all, need } from "./common";
import { nowIso } from "@/offline/idManager";
import { hasPermission, hasAnyPermission } from "@/utils/permissions";
import { remainingOf } from "@/utils/orderHelpers";
import { itemProfit } from "@/utils/profitHelpers";
import { combine, dayStart } from "@/utils/dates";
import { cleanPhone } from "@/utils/validation";

const READ = {
  customers: ["customers.view", "pos.view", "delivery.view"], orders: ["orders.view", "pos.view", "delivery.view", "kitchen.view"], tables: ["tables.view", "pos.view", "reservations.view"],
  kitchenTickets: ["kitchen.view", "pos.view"], payments: ["orders.view", "customers.view", "finance.view"], expenses: ["finance.view"], income: ["finance.view"], financeCategories: ["finance.view"],
  salaries: ["salary.view"], advances: ["salary.view"], cashCollections: ["cashCollection.view"], suppliers: ["suppliers.view", "purchases.view"], purchases: ["purchases.view"], inventory: ["inventory.view", "purchases.view"],
  reservations: ["reservations.view"], shifts: ["shifts.view", "attendance.view", "employees.view"], attendance: ["attendance.view"], stockMovements: ["inventory.view"], notifications: ["notifications.view"],
};
const WRITE = { floors: "floors", tables: "tables", categories: "categories", menuItems: "menuItems", customers: "customers", employees: "employees", inventory: "inventory", suppliers: "suppliers", shifts: "shifts", attendance: "attendance", reservations: "reservations", financeCategories: "finance", income: "finance", heldCarts: null, notifications: null };

const S = (e) => (e === "tables" ? "diningTables" : e);
const byBid = async (db, store, bid) => all(db, store, bid);
const group = (rows, key) => rows.reduce((m, r) => ((m[r[key]] ||= []).push(r), m), {});

const ENRICH = {
  async floors(db, bid, rows) { const t = group(await byBid(db, "tables", bid), "floorId"); return rows.map((f) => { const ts = t[f.id] || []; const c = (s) => ts.filter((x) => x.status === s).length; return { ...f, tableCount: ts.length, available: c("available"), occupied: c("occupied"), reserved: c("reserved"), seats: ts.reduce((s, x) => s + (x.seats || 0), 0) }; }); },
  async tables(db, bid, rows) {
    const [fl, em, od] = await Promise.all([byBid(db, "floors", bid), byBid(db, "employees", bid), byBid(db, "orders", bid)]);
    const F = Object.fromEntries(fl.map((x) => [x.id, x.name])), E = Object.fromEntries(em.map((x) => [x.id, x.name])), O = Object.fromEntries(od.map((x) => [x.id, x]));
    return rows.map((t) => ({ ...t, floorName: F[t.floorId] || "—", waiterName: E[t.waiterId] || "", orderNo: O[t.currentOrderId]?.orderNo, orderAmount: O[t.currentOrderId]?.total || 0 }));
  },
  async categories(db, bid, rows) { const m = group(await byBid(db, "menuItems", bid), "categoryId"); return rows.map((c) => ({ ...c, itemCount: (m[c.id] || []).length })); },
  async menuItems(db, bid, rows) {
    const C = Object.fromEntries((await byBid(db, "categories", bid)).map((c) => [c.id, c.name]));
    return rows.map((m) => ({ ...m, categoryName: C[m.categoryId] || "—", ...(() => { const p = itemProfit(m.price, m.cost); return { profit: p.profit, margin: p.margin }; })() }));
  },
  async customers(db, bid, rows) {
    const o = group((await byBid(db, "orders", bid)).filter((x) => x.customerId && x.status !== "cancelled"), "customerId");
    return rows.map((c) => { const os = o[c.id] || []; const done = os.filter((x) => x.status === "completed"); return { ...c, totalOrders: os.length, totalPurchases: done.reduce((s, x) => s + x.total, 0), totalPaid: done.reduce((s, x) => s + Math.min(x.paid, x.total), 0), balance: done.reduce((s, x) => s + remainingOf(x), 0) }; });
  },
  async suppliers(db, bid, rows) {
    const p = group(await byBid(db, "purchases", bid), "supplierId");
    return rows.map((s) => { const ps = p[s.id] || []; const total = ps.reduce((a, x) => a + x.total, 0), paid = ps.reduce((a, x) => a + x.paid, 0); return { ...s, totalPurchases: total, totalPaid: paid, balance: (s.openingBalance || 0) + total - paid }; });
  },
  async purchases(db, bid, rows) { const S = Object.fromEntries((await byBid(db, "suppliers", bid)).map((s) => [s.id, s.name])); return rows.map((p) => ({ ...p, supplierName: S[p.supplierId] || "—", remaining: p.total - p.paid })); },
  async inventory(db, bid, rows) {
    const S = Object.fromEntries((await byBid(db, "suppliers", bid)).map((s) => [s.id, s.name])); const soon = Date.now() + 14 * 86400000;
    return rows.map((i) => ({ ...i, supplierName: S[i.supplierId] || "", stockStatus: i.currentStock <= 0 ? "out" : i.currentStock <= i.minStock ? "low" : "in_stock", expiring: !!i.expiry && new Date(i.expiry).getTime() < soon }));
  },
  async orders(db, bid, rows) { return rows.map((o) => ({ ...o, remaining: remainingOf(o) })); },
  async salaries(db, bid, rows) { return rows.map((s) => ({ ...s, remaining: Math.max(0, s.payable - s.paid) })); },
  async reservations(db, bid, rows) { const T = Object.fromEntries((await byBid(db, "tables", bid)).map((t) => [t.id, t.name])); return rows.map((r) => ({ ...r, tableName: T[r.tableId] || "—" })); },
  async employees(db, bid, rows) { const S = Object.fromEntries((await byBid(db, "shifts", bid)).map((s) => [s.id, s.name])); return rows.map((e) => ({ ...e, shiftName: S[e.shiftId] || "—" })); },
};
const SUMMARY = {
  orders: (r) => ({ total: r.length, active: r.filter((o) => ["new", "preparing", "ready", "served"].includes(o.status)).length, completed: r.filter((o) => o.status === "completed").length, cancelled: r.filter((o) => o.status === "cancelled").length, unpaid: r.filter((o) => o.status !== "cancelled" && o.remaining > 0 && o.status !== "draft").length }),
  floors: (r) => ({ total: r.length, active: r.filter((f) => f.active !== false).length, tables: r.reduce((s, f) => s + f.tableCount, 0), available: r.reduce((s, f) => s + f.available, 0) }),
  tables: (r) => ({ total: r.length, ...Object.fromEntries(["available", "occupied", "reserved", "cleaning", "out_of_service"].map((s) => [s, r.filter((t) => t.status === s).length])) }),
  menuItems: (r) => ({ total: r.length, available: r.filter((i) => i.available && i.active).length, unavailable: r.filter((i) => !i.available || !i.active).length }),
  customers: (r) => ({ total: r.length, active: r.filter((c) => c.status === "active").length, credit: r.filter((c) => c.balance > 0).length, outstanding: r.reduce((s, c) => s + c.balance, 0) }),
  employees: (r) => ({ total: r.length, active: r.filter((e) => e.status === "active").length, onLeave: r.filter((e) => e.status === "on_leave").length, inactive: r.filter((e) => ["inactive", "resigned", "archived"].includes(e.status)).length }),
  reservations: (r) => { const t = dayStart().toISOString().slice(0, 10); return { total: r.length, today: r.filter((x) => x.date === t).length, upcoming: r.filter((x) => x.date >= t && ["pending", "confirmed"].includes(x.status)).length, confirmed: r.filter((x) => x.status === "confirmed").length, cancelled: r.filter((x) => x.status === "cancelled").length }; },
  inventory: (r) => ({ total: r.length, inStock: r.filter((i) => i.stockStatus === "in_stock").length, low: r.filter((i) => i.stockStatus === "low").length, out: r.filter((i) => i.stockStatus === "out").length, expiring: r.filter((i) => i.expiring).length }),
  salaries: (r) => ({ payable: r.reduce((s, x) => s + x.payable, 0), paid: r.reduce((s, x) => s + x.paid, 0), remaining: r.reduce((s, x) => s + x.remaining, 0) }),
  suppliers: (r) => ({ total: r.length, outstanding: r.reduce((s, x) => s + x.balance, 0) }),
  purchases: (r) => ({ total: r.reduce((s, x) => s + x.total, 0), paid: r.reduce((s, x) => s + x.paid, 0), due: r.reduce((s, x) => s + x.remaining, 0) }),
};

const text = (r, fields) => fields.map((f) => String(r[f] ?? "")).join(" ").toLowerCase();
export async function listEntity(ctx, entity, p = {}) {
  const db = getDb(); const bid = ctx.businessId;
  if (READ[entity] && !hasAnyPermission(ctx.user, READ[entity])) throw err("You do not have access to this data.", "FORBIDDEN");
  let rows = await all(db, entity, bid);
  if (ENRICH[entity]) rows = await ENRICH[entity](db, bid, rows);
  if (p.search && p.searchFields?.length) { const q = p.search.toLowerCase().trim(); rows = rows.filter((r) => text(r, p.searchFields).includes(q)); }
  for (const [k, v] of Object.entries(p.filters || {})) { if (v === "" || v == null || v === "all") continue; rows = rows.filter((r) => (Array.isArray(v) ? v.includes(r[k]) : String(r[k]) === String(v))); }
  if (p.dateField && (p.from || p.to)) rows = rows.filter((r) => { const d = r[p.dateField]; if (!d) return false; const iso = /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(combine(d)).toISOString() : d; return (!p.from || iso >= p.from) && (!p.to || iso <= p.to); });
  const summary = SUMMARY[entity] ? SUMMARY[entity](rows) : {};
  if (entity === "menuItems" && !hasPermission(ctx.user, "menuItems.viewCost")) rows = rows.map(({ cost, profit, margin, variants, ...r }) => ({ ...r, variants: (variants || []).map(({ cost: c, ...v }) => v) }));
  const sort = p.sort || "createdAt", dir = p.order === "asc" ? 1 : -1;
  rows.sort((a, b) => { const x = a[sort] ?? "", y = b[sort] ?? ""; return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true })) * dir; });
  const limit = Math.min(p.limit || 20, 1000), page = Math.max(1, p.page || 1), total = rows.length;
  return { success: true, data: rows.slice((page - 1) * limit, page * limit), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }, summary };
}
export async function getEntity(ctx, entity, id) {
  const db = getDb(); if (READ[entity] && !hasAnyPermission(ctx.user, READ[entity])) throw err("You do not have access to this data.", "FORBIDDEN");
  let r = await db.table(S(entity)).get(id); if (!r || r.businessId !== ctx.businessId) throw err("Record not found.", "NOT_FOUND");
  if (ENRICH[entity]) [r] = await ENRICH[entity](db, ctx.businessId, [r]);
  return { success: true, data: r };
}
async function validate(db, ctx, entity, rec, existing) {
  const bid = ctx.businessId;
  if (entity === "tables") { const dup = (await all(db, "tables", bid)).find((t) => t.floorId === rec.floorId && t.name.toLowerCase() === String(rec.name).toLowerCase() && t.id !== rec.id); if (dup) throw err(`Table ${rec.name} already exists on this floor.`, "VALIDATION_ERROR"); }
  if (entity === "customers" && rec.phone) { const dup = (await all(db, "customers", bid)).find((c) => cleanPhone(c.phone) === cleanPhone(rec.phone) && c.id !== rec.id); if (dup) throw err(`A customer with this mobile number already exists (${dup.name}).`, "VALIDATION_ERROR"); }
  if (entity === "employees") {
    const dup = [...(await all(db, "employees", bid)), ...(await db.users.toArray())].find((u) => rec.email && u.email?.toLowerCase() === rec.email.toLowerCase() && u.id !== rec.id);
    if (dup) throw err("This login email is already in use.", "VALIDATION_ERROR");
  }
  if (entity === "reservations") {
    const t = await db.diningTables.get(rec.tableId); if (!t) throw err("Select a table.", "VALIDATION_ERROR");
    if (rec.guests > t.seats) throw err(`Table ${t.name} seats only ${t.seats} guests.`, "VALIDATION_ERROR");
    if (rec.endTime <= rec.startTime) throw err("End time must be after start time.", "VALIDATION_ERROR");
    if (["pending", "confirmed", "arrived"].includes(rec.status)) {
      const clash = (await all(db, "reservations", bid)).find((r) => r.id !== rec.id && r.tableId === rec.tableId && r.date === rec.date && ["pending", "confirmed", "arrived"].includes(r.status) && r.startTime < rec.endTime && rec.startTime < r.endTime);
      if (clash) throw err(`Table ${t.name} is already reserved ${clash.startTime}–${clash.endTime} (${clash.customerName}).`, "VALIDATION_ERROR");
    }
  }
}
async function prep(db, entity, data) {
  const d = { ...data };
  if (entity === "employees") { if (d.password) d.passwordHash = await hashPassword(d.password); delete d.password; d.email = d.email?.trim().toLowerCase(); }
  if (entity === "tables" && !d.status) d.status = "available";
  if (entity === "attendance" && d.employeeId) { const e = await db.employees.get(d.employeeId); d.employeeName = e?.name || ""; if (!d.checkIn && ["present", "late", "half_day"].includes(d.status) && d.date === new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10)) d.checkIn = nowIso(); d.approved = true; }
  if (entity === "reservations" && d.tableId) { const t = await db.diningTables.get(d.tableId); d.floorId = t?.floorId || d.floorId; }
  return d;
}
export async function createEntity(ctx, entity, data) {
  const db = getDb(); if (!(entity in WRITE)) throw err("This record type cannot be created directly.");
  if (WRITE[entity]) need(ctx, WRITE[entity] === "finance" ? (entity === "income" ? "finance.addIncome" : "finance.addExpense") : `${WRITE[entity]}.create`);
  const rec = stamp(ctx, await prep(db, entity, data));
  await db.transaction("rw", [...new Set([db.diningTables, db.table(S(entity)), db.users, db.employees, db.customers, db.reservations])], async () => { await validate(db, ctx, entity, rec); await db.table(S(entity)).add(rec); });
  await queueOperation(ctx.businessId, entity, "create", rec.id, rec);
  return { success: true, data: rec };
}
export async function updateEntity(ctx, entity, id, data) {
  const db = getDb(); if (!(entity in WRITE)) throw err("This record type cannot be edited directly.");
  if (WRITE[entity]) need(ctx, WRITE[entity] === "finance" ? (entity === "income" ? "finance.addIncome" : "finance.addExpense") : `${WRITE[entity]}.update`);
  const old = await db.table(S(entity)).get(id); if (!old || old.businessId !== ctx.businessId) throw err("Record not found.", "NOT_FOUND");
  const patch = await prep(db, entity, data); delete patch.id; delete patch.businessId;
  if (entity === "employees" && patch.permissions) need(ctx, "employees.permissions");
  const rec = { ...old, ...patch, updatedAt: nowIso(), version: (old.version || 1) + 1 };
  await db.transaction("rw", [...new Set([db.diningTables, db.table(S(entity)), db.users, db.employees, db.customers, db.reservations])], async () => { await validate(db, ctx, entity, rec); await db.table(S(entity)).put(rec); });
  await queueOperation(ctx.businessId, entity, "update", id, patch);
  return { success: true, data: rec };
}
export async function removeEntity(ctx, entity, id) {
  const db = getDb(); if (!(entity in WRITE)) throw err("This record type cannot be deleted.");
  if (WRITE[entity]) need(ctx, WRITE[entity] === "finance" ? "finance.addExpense" : `${WRITE[entity]}.update`);
  const bid = ctx.businessId; const rec = await db.table(S(entity)).get(id); if (!rec || rec.businessId !== bid) throw err("Record not found.", "NOT_FOUND");
  const used = async (store, key) => (await db.table(store).where("businessId").equals(bid).toArray()).some((r) => r[key] === id);
  if (entity === "floors" && (await used("tables", "floorId"))) throw err("This floor has tables. Move or delete them first, or deactivate the floor.", "IN_USE");
  if (entity === "categories" && (await used("menuItems", "categoryId"))) throw err("This category has menu items. Deactivate it instead.", "IN_USE");
  if (entity === "tables" && (rec.currentOrderId || (await used("orders", "tableId")))) throw err("This table is used by orders. Mark it Out of Service instead.", "IN_USE");
  if (entity === "menuItems") { const os = await all(db, "orders", bid); if (os.some((o) => o.items?.some((l) => l.itemId === id))) throw err("This item exists in past orders. Mark it unavailable instead.", "IN_USE"); }
  if (entity === "financeCategories" && (rec.system || (await used("expenses", "categoryId")) || (await used("income", "categoryId")))) throw err("This category is used in financial records. Deactivate it instead.", "IN_USE");
  if (entity === "customers" && (await used("orders", "customerId"))) throw err("This customer has orders. Deactivate instead.", "IN_USE");
  if (["employees", "suppliers"].includes(entity)) throw err("Employees and suppliers keep history. Deactivate instead.", "IN_USE");
  await db.table(S(entity)).delete(id);
  await queueOperation(ctx.businessId, entity, "remove", id, { id });
  return { success: true, data: { id } };
}
