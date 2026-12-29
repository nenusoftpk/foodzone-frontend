import { getDb } from "@/offline/db";
import { nowIso } from "@/offline/idManager";
import { STORES, BUSINESS_STORES, SCHEMA_VERSION } from "@/offline/schema";
import { err, need, all, getSettings, notify } from "./common";
import { remainingOf } from "@/utils/orderHelpers";
import { minutesSince } from "@/utils/dates";
import { queueOperation } from "@/offline/outbox";
import { hasAnyPermission } from "@/utils/permissions";
import { DEMO_BUSINESS_ID } from "@/config/appConfig";
import { seedDemo } from "@/fakeData/seed";

export async function getSettingsOp(ctx) { const s = await getSettings(getDb(), ctx.businessId); const b = await getDb().businesses.get(ctx.businessId); return { ...s, demo: !!b?.demo }; }
export async function saveSettings(ctx, data) {
  need(ctx, "settings.update");
  const db = getDb();
  const s = await getSettings(db, ctx.businessId);
  if (!s) throw err("Settings not found.");
  await db.settings.put({ ...s, ...data, id: s.id, businessId: ctx.businessId, updatedAt: nowIso() });
  if (data.name) {
    const b = await db.businesses.get(ctx.businessId);
    if (b) await db.businesses.put({ ...b, name: data.name });
  }

  await queueOperation(ctx.businessId, "settings", "saveSettings", s.id, data);

  return { ok: true };
}
export async function refreshNotifications(ctx) {
  const db = getDb(), bid = ctx.businessId; if (!hasAnyPermission(ctx.user, ["notifications.view"])) return { ok: true };
  const [inv, orders, tickets, sups, purchases, resv, custs] = await Promise.all(["inventory", "orders", "kitchenTickets", "suppliers", "purchases", "reservations", "customers"].map((s) => all(db, s, bid)));
  for (const i of inv) if (i.currentStock <= i.minStock) await db.notifications.get(`${bid}:low:${i.id}`) || await notify(db, bid, { title: "Low stock", message: `${i.name}: ${i.currentStock} ${i.unit} left (minimum ${i.minStock}).`, kind: "warning", href: "/inventory", key: `low:${i.id}` });
  for (const t of tickets.filter((t) => ["pending", "preparing"].includes(t.status) && minutesSince(t.createdAt) > 30)) await db.notifications.get(`${bid}:late:${t.id}`) || await notify(db, bid, { title: "Delayed kitchen order", message: `${t.orderNo} (${t.station}) waiting ${minutesSince(t.createdAt)} min.`, kind: "danger", href: "/kitchen", key: `late:${t.id}` });
  const bal = {}; for (const o of orders.filter((o) => o.status === "completed" && o.customerId && remainingOf(o) > 0)) bal[o.customerId] = (bal[o.customerId] || 0) + remainingOf(o);
  for (const c of custs) if (bal[c.id] > 0) await db.notifications.get(`${bid}:bal:${c.id}`) || await notify(db, bid, { title: "Customer balance", message: `${c.name} owes Rs. ${bal[c.id]}.`, kind: "info", href: `/customers/${c.id}`, key: `bal:${c.id}` });
  for (const s of sups) { const d = purchases.filter((p) => p.supplierId === s.id).reduce((a, p) => a + p.total - p.paid, 0); if (d > 0) await db.notifications.get(`${bid}:sup:${s.id}`) || await notify(db, bid, { title: "Supplier payment due", message: `${s.name}: Rs. ${d} unpaid.`, kind: "warning", href: "/suppliers", key: `sup:${s.id}` }); }
  return { ok: true };
}
export async function markNotifications(ctx, { id, all: allFlag, read = 1, remove }) {
  const db = getDb();
  if (remove && id) {
    await db.notifications.delete(id);
    await queueOperation(ctx.businessId, "notifications", "markNotifications", id, { id, remove: true });
    return { ok: true };
  }
  const rows = allFlag ? (await all(db, "notifications", ctx.businessId)) : [await db.notifications.get(id)];
  for (const n of rows.filter(Boolean)) await db.notifications.put({ ...n, read });

  await queueOperation(ctx.businessId, "notifications", "markNotifications", id || "all", {
    id,
    all: allFlag,
    read,
    remove,
  });

  return { ok: true };
}
export async function globalSearch(ctx, { q }) {
  const db = getDb(), bid = ctx.businessId, s = (q || "").toLowerCase().trim(); if (s.length < 2) return [];
  const can = (p) => hasAnyPermission(ctx.user, p);
  const run = async (store, perms, fields, map) => (can(perms) ? (await all(db, store, bid)).filter((r) => fields.some((f) => String(r[f] ?? "").toLowerCase().includes(s))).slice(0, 5).map(map) : []);
  const g = [
    ["Orders", await run("orders", ["orders.view"], ["orderNo", "customerName", "tableName"], (r) => ({ id: r.id, title: r.orderNo, sub: r.customerName || r.tableName || r.type, href: `/orders/${r.id}` }))],
    ["Customers", await run("customers", ["customers.view"], ["name", "phone"], (r) => ({ id: r.id, title: r.name, sub: r.phone, href: `/customers/${r.id}` }))],
    ["Employees", await run("employees", ["employees.view"], ["name", "code", "email"], (r) => ({ id: r.id, title: r.name, sub: r.designation, href: `/employees/${r.id}` }))],
    ["Menu items", await run("menuItems", ["menuItems.view"], ["name", "code"], (r) => ({ id: r.id, title: r.name, sub: `Rs. ${r.price}`, href: "/menu-items" }))],
    ["Tables", await run("tables", ["tables.view"], ["name"], (r) => ({ id: r.id, title: `Table ${r.name}`, sub: r.status, href: "/tables" }))],
    ["Suppliers", await run("suppliers", ["suppliers.view"], ["name", "company"], (r) => ({ id: r.id, title: r.name, sub: r.company, href: `/suppliers/${r.id}` }))],
    ["Expenses", await run("expenses", ["finance.view"], ["number", "description", "categoryName"], (r) => ({ id: r.id, title: r.number, sub: r.description, href: "/income-expenses" }))],
    ["Cash collections", await run("cashCollections", ["cashCollection.view"], ["number"], (r) => ({ id: r.id, title: r.number, sub: r.status, href: `/income-expenses/cash-collection/${r.id}` }))],
  ];
  return g.filter(([, items]) => items.length).map(([group, items]) => ({ group, items }));
}
// Backup / restore ------------------------------------------------------------
export async function exportBackup(ctx) {
  need(ctx, "settings.view"); const db = getDb(), bid = ctx.businessId; const data = {};
  for (const s of BUSINESS_STORES) data[s] = await all(db, s, bid);
  data.meta = (await db.meta.where("key").startsWith(`counter:${bid}`).toArray());
  return { app: "restaurant-pos", schemaVersion: SCHEMA_VERSION, businessId: bid, exportedAt: nowIso(), business: await db.businesses.get(bid), users: (await db.users.where("businessId").equals(bid).toArray()), data };
}
export async function importBackup(ctx, { backup }) {
  need(ctx, "settings.update"); const db = getDb(), bid = ctx.businessId;
  if (backup?.app !== "restaurant-pos" || !backup.data) throw err("This is not a Restaurant POS backup file.", "VALIDATION_ERROR");
  if (backup.schemaVersion !== SCHEMA_VERSION) throw err(`Backup schema version ${backup.schemaVersion} is not compatible (expected ${SCHEMA_VERSION}).`, "VALIDATION_ERROR");
  if (backup.businessId !== bid) throw err("This backup belongs to a different restaurant. Log in to that restaurant to restore it (data is never mixed).", "VALIDATION_ERROR");
  for (const s of BUSINESS_STORES) if (backup.data[s] && !Array.isArray(backup.data[s])) throw err(`Invalid backup section: ${s}`, "VALIDATION_ERROR");
  const ids = new Set((backup.data.floors || []).map((f) => f.id)); const bad = (backup.data.diningTables || []).find((t) => !ids.has(t.floorId));
  if (bad) throw err(`Invalid relationship: table ${bad.name} references a missing floor.`, "VALIDATION_ERROR");
  await db.transaction("rw", BUSINESS_STORES.map((s) => db.table(s)).concat([db.meta]), async () => {
    for (const s of BUSINESS_STORES) { await db.table(s).where("businessId").equals(bid).delete(); if (backup.data[s]?.length) await db.table(s).bulkPut(backup.data[s]); }
    if (backup.data.meta?.length) await db.meta.bulkPut(backup.data.meta);
  });
  return { ok: true };
}
export async function resetDemoData(ctx) { need(ctx, "settings.update"); if (ctx.businessId !== DEMO_BUSINESS_ID) throw err("Only the demo restaurant can be reset.", "FORBIDDEN"); await seedDemo(); return { ok: true }; }
export async function dbInfo(ctx) { const db = getDb(); const counts = {}; for (const s of ["orders", "customers", "menuItems", "payments", "expenses"]) counts[s] = await db.table(s).where("businessId").equals(ctx.businessId).count(); const last = (await all(db, "orders", ctx.businessId)).map((o) => o.updatedAt).sort().pop(); return { counts, lastSave: last || null, pending: await db.outbox.where("businessId").equals(ctx.businessId).count() }; }
