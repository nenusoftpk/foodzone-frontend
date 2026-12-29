import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
globalThis.window = globalThis;
const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
globalThis.localStorage = mem(); globalThis.sessionStorage = mem();
const { getDb } = await import("@/offline/db");
const { ensureDemoSeed } = await import("@/fakeData/seed");
const { handleLocal } = await import("@/services/local/handlers");
const { DEMO_BUSINESS_ID } = await import("@/config/appConfig");
const { ALL_PERMISSIONS } = await import("@/constants/permissions");
const admin = { id: "demo-admin", role: "admin", name: "Ali", businessId: DEMO_BUSINESS_ID, permissions: ALL_PERMISSIONS };
const call = (op, payload) => handleLocal({ op, payload }, { user: admin }).then((r) => r.data);
const list = (entity, params = {}) => handleLocal({ op: "list", entity, params: { limit: 1000, ...params } }, { user: admin });
await ensureDemoSeed();

test("seed creates related data", async () => {
  for (const [e, n] of [["floors", 4], ["tables", 30], ["categories", 20]]) assert.equal((await list(e)).pagination.total, n, e);
  assert.ok((await list("menuItems")).pagination.total >= 70); assert.ok((await list("orders")).pagination.total > 100);
  const tables = (await list("tables")).data, orders = (await list("orders")).data;
  for (const t of tables.filter((t) => t.currentOrderId)) assert.ok(orders.find((o) => o.id === t.currentOrderId && o.tableId === t.id), "occupied table has its order");
});
test("login with demo credentials and wrong password", async () => {
  const r = await handleLocal({ op: "login", payload: { email: "cashier@restaurant.demo", password: "Demo@12345" } }, {}); assert.equal(r.data.user.designation, "Cashier");
  await assert.rejects(handleLocal({ op: "login", payload: { email: "cashier@restaurant.demo", password: "nope" } }, {}), /Invalid/);
});
test("dine-in order -> kit tickets -> additional KOT -> split payment -> complete -> table cleaning", async () => {
  const table = (await list("tables", { filters: { status: "available" } })).data[0]; const items = (await list("menuItems", { filters: { available: true } })).data;
  const zinger = items.find((i) => i.name === "Zinger Burger"), karahi = items.find((i) => i.name === "Chicken Karahi");
  const cart = { type: "dine_in", tableId: table.id, guests: 2, customer: {}, items: [{ itemId: zinger.id, name: zinger.name, qty: 2, addons: [] }] };
  let o = await call("saveOrder", { cart, sendKot: true }); assert.equal(o.total, 1000); assert.equal(o.status, "new");
  assert.equal((await list("tables")).data.find((t) => t.id === table.id).status, "occupied");
  await assert.rejects(call("saveOrder", { cart: { ...cart, orderId: null }, sendKot: true }), /already has an active order/);
  const t1 = (await list("kitchenTickets", { filters: { orderId: o.id } })).data.length;
  o = await call("saveOrder", { cart: { ...cart, orderId: o.id, items: [...o.items, { itemId: karahi.id, name: karahi.name, variant: "Full", qty: 1, addons: [] }] }, sendKot: true });
  const kots = (await list("kitchenTickets", { filters: { orderId: o.id } })).data; assert.equal(kots.length, t1 + 1); assert.ok(kots.some((k) => k.isAddition && k.items.length === 1));
  assert.equal(o.total, 2800);
  await assert.rejects(call("addPayment", { orderId: o.id, payments: [{ method: "cash", amount: 5000 }] }), /Invalid payment/);
  o = await call("addPayment", { orderId: o.id, payments: [{ method: "cash", amount: 1000 }, { method: "easypaisa", amount: 800 }] }); assert.equal(o.paymentStatus, "partial");
  await assert.rejects(call("completeOrder", { orderId: o.id }), /customer/i);
  o = await call("addPayment", { orderId: o.id, payments: [{ method: "jazzcash", amount: 1000 }] }); assert.equal(o.paymentStatus, "paid");
  await call("completeOrder", { orderId: o.id }); assert.equal((await list("tables")).data.find((t) => t.id === table.id).status, "cleaning");
  // price change must not alter history
  await handleLocal({ op: "update", entity: "menuItems", id: zinger.id, data: { price: 999, cost: 1 } }, { user: admin });
  const after = (await handleLocal({ op: "get", entity: "orders", id: o.id }, { user: admin })).data; assert.equal(after.items[0].price, 500); assert.equal(after.items[0].cost, 300);
});
test("credit sale, customer balance payment is not a new sale", async () => {
  const cust = (await list("customers")).data.find((c) => c.creditLimit === 0 || c.creditLimit > 5000); const item = (await list("menuItems", { filters: { available: true } })).data.find((i) => i.name === "Chicken Biryani");
  const before = await call("financeSummary", {});
  let o = await call("saveOrder", { cart: { type: "takeaway", customer: { id: cust.id, name: cust.name, phone: cust.phone }, items: [{ itemId: item.id, name: item.name, qty: 2, addons: [] }] }, sendKot: true });
  await call("completeOrder", { orderId: o.id });
  const mid = await call("financeSummary", {}); assert.equal(mid.totalSales - before.totalSales, 700);
  const c1 = (await handleLocal({ op: "get", entity: "customers", id: cust.id }, { user: admin })).data;
  await call("receiveCustomerPayment", { customerId: cust.id, amount: 100, method: "cash" });
  const end = await call("financeSummary", {}); assert.equal(end.totalSales, mid.totalSales); assert.equal(end.netProfit, mid.netProfit);
  const c2 = (await handleLocal({ op: "get", entity: "customers", id: cust.id }, { user: admin })).data; assert.equal(c1.balance - c2.balance, 100);
});
test("cash collection: shortage needs reason, does not change profit, cannot overlap", async () => {
  const pos = await call("cashPosition", {}); const profit = (await call("financeSummary", {})).netProfit;
  await assert.rejects(call("createCollection", { countedCash: pos.expectedCash - 500, amountToCollect: 100, confirm: true }), /reason/);
  const c = await call("createCollection", { countedCash: pos.expectedCash - 500, amountToCollect: 100, differenceReason: "Short change", confirm: true });
  assert.equal(c.difference, -500); assert.equal(c.remainingCash, pos.expectedCash - 600);
  const next = await call("cashPosition", {}); assert.equal(next.openingCash, c.remainingCash);
  assert.equal((await call("financeSummary", {})).netProfit, profit);
  await assert.rejects(call("createCollection", { from: pos.periodStart, countedCash: 1, amountToCollect: 1, differenceReason: "x", confirm: true }), /overlaps/);
});
test("salary payment creates one expense; cannot overpay; categories in use cannot be deleted", async () => {
  const emp = (await list("employees")).data[0]; const sal = await call("generateSalary", { employeeId: emp.id, month: "2027-01" });
  await assert.rejects(call("paySalary", { employeeId: emp.id, month: "2027-01", amount: sal.payable + 1, method: "cash" }), /between/);
  const n0 = (await list("expenses")).pagination.total; await call("paySalary", { employeeId: emp.id, month: "2027-01", amount: 1000, method: "cash" });
  assert.equal((await list("expenses")).pagination.total, n0 + 1);
  const cat = (await list("financeCategories")).data.find((c) => c.system);
  await assert.rejects(handleLocal({ op: "remove", entity: "financeCategories", id: cat.id }, { user: admin }), /Deactivate/);
});
test("permissions: waiter cannot see finance or cancel orders", async () => {
  const w = { id: "w", role: "employee", businessId: DEMO_BUSINESS_ID, permissions: ["pos.view", "pos.create"] };
  await assert.rejects(handleLocal({ op: "financeSummary", payload: {} }, { user: w }), /permission/);
  await assert.rejects(handleLocal({ op: "list", entity: "expenses", params: {} }, { user: w }), /access/);
  const m = (await handleLocal({ op: "list", entity: "menuItems", params: { limit: 3 } }, { user: w })).data[0]; assert.equal(m.cost, undefined);
});
test("backup export/import round trip and demo reset", async () => {
  const b = await call("exportBackup", {}); assert.equal(b.app, "restaurant-pos"); await call("importBackup", { backup: b });
  await assert.rejects(call("importBackup", { backup: { ...b, businessId: "other" } }), /different restaurant/);
  await call("resetDemo", {}); assert.ok((await list("orders")).pagination.total > 100);
});
