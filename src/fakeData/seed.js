import { getDb } from "@/offline/db";
import { uid, nowIso } from "@/offline/idManager";
import { hashPassword } from "@/offline/offlineAuth";
import { BUSINESS_STORES } from "@/offline/schema";
import { DEMO_BUSINESS_ID, SEED_VERSION, DEMO_PASSWORD } from "@/config/appConfig";
import { FLOORS, CATEGORIES, ITEMS, ADDONS, ADDON_CATS, stationOf, CUSTOMER_NAMES, AREAS, EMPLOYEES, INVENTORY, SUPPLIERS } from "./fixtures/catalog";
import { ROLE_PRESETS } from "@/constants/permissions";
import { calcOrderTotals } from "@/utils/calculations";
import { derivePaymentStatus } from "@/utils/orderHelpers";
import { dayStart, addDays, monthKey, monthStart } from "@/utils/dates";

export const FINANCE_CATEGORIES = [
  ["Dine-In Sales", "income", "sales_revenue", true], ["Takeaway Sales", "income", "sales_revenue", true], ["Delivery Sales", "income", "sales_revenue", true], ["Catering", "income", "other_income"], ["Other Income", "income", "other_income"],
  ["Employee Salary", "expense", "salary_payment", true], ["Employee Advance", "expense", "employee_advance", true], ["Stock Purchase", "expense", "stock_purchase", true], ["Supplier Payment", "expense", "supplier_settlement", true],
  ...["Rent", "Electricity", "Gas", "Water", "Internet", "Cleaning", "Maintenance", "Repairs", "Marketing", "Delivery Expense", "Transport", "Packing", "Equipment", "Miscellaneous"].map((n) => [n, "expense", "operating_expense"]),
];
// Shared by demo seeding and local signup. New restaurants get settings + categories + shifts, but NO orders.
export async function initBusinessDefaults(db, bid, info = {}) {
  const t = nowIso(); const base = { businessId: bid, createdAt: t, updatedAt: t, createdBy: "system" };
  await db.settings.add({ id: `settings-${bid}`, ...base, name: info.name || "My Restaurant", address: info.address || "", phone: info.phone || "", email: info.email || "", logo: null, hours: "11:00 AM – 12:00 AM", currency: "PKR", timezone: "Asia/Karachi", dateFormat: "dd MMM yyyy", cutoff: "04:00",
    defaultOrderType: "dine_in", discountsEnabled: true, taxEnabled: false, taxRate: 5, serviceEnabled: false, serviceAmount: 0, allowCredit: true, requireCustomerForUnpaid: true,
    deliveryEnabled: true, defaultDeliveryCharge: 0, freeDelivery: true, areaCharges: [], receiptWidth: "80mm", headerMessage: "", footerMessage: "Thank you for dining with us!", showCustomer: true, showTax: true, showPayments: true, openingCash: 5000, demoVideoUrl: "" });
  await db.financeCategories.bulkAdd(FINANCE_CATEGORIES.map(([name, type, classification, system]) => ({ id: uid(), ...base, name, type, classification, system: !!system, active: true, description: "" })));
  await db.shifts.bulkAdd([["Morning", "08:00", "16:00"], ["Evening", "16:00", "00:00"], ["Night", "00:00", "08:00"]].map(([name, start, end]) => ({ id: uid(), ...base, name, start, end, breakMinutes: 30, active: true })));
}
function rng(seed) { let a = seed; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export async function wipeBusiness(db, bid) {
  await db.transaction("rw", BUSINESS_STORES.map((s) => db.table(s)), async () => { for (const s of BUSINESS_STORES) await db.table(s).where("businessId").equals(bid).delete(); });
  await db.meta.where("key").startsWith(`counter:${bid}`).delete();
}
export async function seedDemo() {
  const db = getDb(), bid = DEMO_BUSINESS_ID, R = rng(2026);
  const pick = (a) => a[Math.floor(R() * a.length)], int = (a, b) => a + Math.floor(R() * (b - a + 1));
  const now = Date.now(), iso = (ms) => new Date(ms).toISOString();
  const mk = (extra, ts = now) => ({ id: uid(), businessId: bid, createdAt: iso(ts), updatedAt: iso(ts), createdBy: "system", ...extra });
  await wipeBusiness(db, bid);
  await db.businesses.put({ id: bid, name: "DineO Restaurant", demo: true, createdAt: nowIso() });
  const pw = await hashPassword(DEMO_PASSWORD);
  await db.users.put({ id: "demo-admin", businessId: bid, email: "admin@restaurant.demo", passwordHash: pw, name: "Ali Hassan", role: "admin", designation: "Owner", mobile: "0300 1234567", status: "active" });
  await initBusinessDefaults(db, bid, { name: "DineO Restaurant", address: "Main Boulevard, Gulberg III, Lahore", phone: "042-35761234", email: "info@dineo.pk" });
  const fcats = await db.financeCategories.where("businessId").equals(bid).toArray(); const fc = (n) => fcats.find((c) => c.name === n);
  const shifts = await db.shifts.where("businessId").equals(bid).toArray();
  // floors + tables
  const floors = FLOORS.map(([name, code], i) => mk({ name, code, description: "", order: i + 1, active: true }));
  const tables = []; let n = 1;
  FLOORS.forEach(([, , count], fi) => { for (let k = 0; k < count; k++, n++) tables.push(mk({ name: `T${n}`, floorId: floors[fi].id, seats: [2, 4, 4, 6][k % 4], shape: ["round", "square", "rectangle"][k % 3], status: "available", currentOrderId: null, waiterId: null, position: n })); });
  // categories + menu
  const cats = CATEGORIES.map((name, i) => mk({ name, description: "", order: i + 1, active: true, image: null }));
  const catId = Object.fromEntries(cats.map((c) => [c.name, c.id]));
  const menu = ITEMS.map(([name, cat, cost, price, variants], i) => {
    const vs = (variants || []).map(([vn, c, p]) => ({ name: vn, cost: c, price: p }));
    return mk({ name, code: `ITM-${String(i + 1).padStart(3, "0")}`, categoryId: catId[cat], description: "", cost: vs[0]?.cost ?? cost, price: vs[0]?.price ?? price, unit: "plate", portion: vs.length ? vs[0].name : "Regular", station: stationOf(cat), prepTime: int(8, 25), available: !["Mutton Chops", "Paya"].includes(name), active: true, variants: vs, addons: ADDON_CATS.includes(cat) ? ADDONS : [], image: null });
  });
  // employees (12+ with logins)
  const emps = EMPLOYEES.map(([name, designation, salaryType, basic, login], i) => mk({ code: `EMP-${String(i + 1).padStart(3, "0")}`, name, designation, role: "employee", email: `${login || "emp" + (i + 1)}@restaurant.demo`, passwordHash: pw, permissions: ROLE_PRESETS[designation] || [], salaryType, basicSalary: basic, shiftId: shifts[i % 2].id, status: i === 12 ? "on_leave" : "active", mobile: `03${int(0, 4)}${int(1000000, 9999999)}`, cnic: `35202-${int(1000000, 9999999)}-${int(1, 9)}`, address: "Lahore", joiningDate: "2024-03-01", assignedFloorIds: [], assignedTableIds: [], station: designation === "Chef" || designation === "Kitchen Staff" ? "" : "", photo: null }));
  const waiters = emps.filter((e) => e.designation === "Waiter"), riders = emps.filter((e) => e.designation === "Delivery Rider");
  tables.forEach((t, i) => { const w = waiters[Math.floor(i / 8) % waiters.length]; t.waiterId = w.id; w.assignedTableIds.push(t.id); });
  const cashier = emps.find((e) => e.designation === "Cashier");
  // customers
  const custs = Array.from({ length: 30 }, (_, i) => mk({ name: CUSTOMER_NAMES[i % CUSTOMER_NAMES.length] + (i >= 20 ? ` ${i - 19}` : ""), phone: `03${int(0, 4)}${int(10000000, 99999999)}`.slice(0, 11), address: `House ${int(1, 300)}, ${pick(AREAS)}, Lahore`, area: pick(AREAS), creditLimit: i % 4 === 0 ? 20000 : 0, notes: "", status: "active", addresses: [] }));
  const credit = custs.filter((c) => c.creditLimit > 0);
  // orders
  const orders = [], payments = [], tickets = [], moves = [];
  let on = 1000, kn = 100;
  const methods = ["cash", "cash", "cash", "cash", "easypaisa", "easypaisa", "jazzcash", "card", "bank_transfer"];
  const buildLines = () => Array.from({ length: int(1, 4) }, () => { const m = pick(menu.filter((x) => x.available)); const v = m.variants.length ? pick(m.variants) : null; const addons = m.addons.length && R() < 0.2 ? [pick(m.addons)].map((a) => ({ name: a.name, price: a.price, cost: a.cost })) : []; return { lineId: uid(), itemId: m.id, name: m.name + (v ? ` (${v.name})` : ""), variant: v?.name || null, qty: int(1, 3), price: v ? v.price : m.price, cost: v ? v.cost : m.cost, addons, note: R() < 0.1 ? "Less spicy" : "", station: m.station }; });
  const makeOrder = (ts, o) => {
    const lines = buildLines(); const delivery = o.type === "delivery" && R() < 0.4 ? 150 : 0;
    const disc = R() < 0.08 ? 100 : 0; const totals = calcOrderTotals(lines, { discountType: "amount", discountValue: disc, delivery });
    const c = o.customer; const t = o.table;
    return mk({ orderNo: `ORD-${++on}`, type: o.type, status: o.status, paid: 0, refunded: 0, paymentStatus: "unpaid", deliveryStatus: o.deliveryStatus || null, floorId: t?.floorId || null, floorName: t ? floors.find((f) => f.id === t.floorId).name : "", tableId: t?.id || null, tableName: t?.name || "", guests: t ? int(1, t.seats) : 0,
      customerId: c?.id || null, customerName: c?.name || "", customerPhone: c?.phone || "", address: o.type === "delivery" ? c.address : "", area: o.type === "delivery" ? c.area : "", landmark: "", waiterId: t ? t.waiterId : null, waiterName: t ? emps.find((e) => e.id === t.waiterId).name : "", riderId: o.rider?.id || null, riderName: o.rider?.name || "", cashierName: cashier.name,
      discountType: "amount", discountValue: disc, notes: "", items: lines.map((l) => ({ ...l, sentQty: l.qty })), ...totals, statusHistory: [{ status: o.status, at: iso(ts) }], completedAt: o.status === "completed" ? iso(ts + 40 * 60000) : null }, ts);
  };
  const pay = (order, amount, method, ts, type = "sale", location = "register") => { if (amount <= 0) return; payments.push(mk({ orderId: order.id, orderNo: order.orderNo, customerId: order.customerId, method, amount, type, location, reference: "", receivedBy: cashier.name }, ts)); order.paid += amount; };
  const todayStart = dayStart().getTime();
  for (let d = 44; d >= 0; d--) {
    const day = dayStart(addDays(now, -d)).getTime(); const count = d === 0 ? 9 : int(2, 5) + (new Date(day).getDay() % 6 === 5 ? 2 : 0);
    for (let k = 0; k < count; k++) {
      const ts = day + (int(11, 22) * 60 + int(0, 59)) * 60000 + 5 * 3600000 - 5 * 3600000 + 0; const when = ts - 5 * 3600000 + 5 * 3600000; if (when > now - 3600000) continue;
      const type = pick(["dine_in", "dine_in", "dine_in", "takeaway", "takeaway", "delivery"]);
      const cancelled = R() < 0.05;
      const scen = R();
      let customer = type === "delivery" ? pick(custs) : type === "takeaway" && R() < 0.4 ? pick(custs) : null;
      if (!cancelled && scen > 0.8) customer = pick(credit);
      const o = makeOrder(when, { type, status: cancelled ? "cancelled" : "completed", table: type === "dine_in" ? pick(tables) : null, customer, rider: type === "delivery" ? pick(riders) : null, deliveryStatus: type === "delivery" ? (cancelled ? "cancelled" : "delivered") : null });
      if (cancelled) { o.cancelReason = "Customer left"; o.paymentStatus = "unpaid"; orders.push(o); continue; }
      const m = pick(methods);
      if (scen <= 0.7) pay(o, o.total, m, when + 30 * 60000);
      else if (scen <= 0.8) { const a = Math.round(o.total / 2); pay(o, a, "cash", when + 30 * 60000); pay(o, o.total - a, pick(["easypaisa", "jazzcash", "card"]), when + 30 * 60000); }
      else if (scen <= 0.92) { pay(o, Math.round(o.total * 0.4), "cash", when + 30 * 60000); }
      if (o.paid < o.total && d > 5 && R() < 0.5) pay(o, o.total - o.paid, pick(["cash", "easypaisa"]), Math.min(now - 60000, when + 3 * 86400000), "balance");
      o.paymentStatus = derivePaymentStatus(o); orders.push(o);
    }
  }
  // live operations today: 6 dine-in tables + 3 deliveries
  const free = tables.filter((t) => t.floorId === floors[0].id || t.floorId === floors[1].id).slice(0, 12);
  [["new", 0], ["preparing", 1], ["preparing", 2], ["ready", 3], ["served", 4], ["new", 5]].forEach(([status, i], k) => {
    const t = free[i * 2]; const ts = now - (10 + k * 9) * 60000; const o = makeOrder(ts, { type: "dine_in", status, table: t });
    if (k === 4) { pay(o, Math.round(o.total / 2), "cash", now - 60000); o.paymentStatus = derivePaymentStatus(o); }
    orders.push(o); t.status = "occupied"; t.currentOrderId = o.id; t.orderStartedAt = iso(ts);
    const groups = {}; o.items.forEach((l) => (groups[l.station] ||= []).push(l));
    const itemStatus = { new: "pending", preparing: k % 2 ? "preparing" : "pending", ready: "ready", served: "served" }[status];
    Object.entries(groups).forEach(([station, ls]) => { const items = ls.map((l, j) => ({ lineId: l.lineId, name: l.name, qty: l.qty, note: l.note, status: status === "preparing" && j === 0 ? "ready" : itemStatus })); const st = items.every((x) => x.status === "served") ? "served" : items.every((x) => ["ready", "served"].includes(x.status)) ? "ready" : items.some((x) => x.status !== "pending") ? "preparing" : "pending"; tickets.push(mk({ kotNo: `KOT-${++kn}`, orderId: o.id, orderNo: o.orderNo, tableName: t.name, orderType: "dine_in", station, isAddition: false, status: st, items }, ts)); });
  });
  [["new", "new"], ["preparing", "assigned"], ["ready", "on_the_way"]].forEach(([status, ds], k) => {
    const ts = now - (15 + k * 12) * 60000; const o = makeOrder(ts, { type: "delivery", status, customer: custs[k], rider: ds === "new" ? null : riders[k % riders.length], deliveryStatus: ds });
    if (ds === "on_the_way") { o.dispatchedAt = iso(now - 8 * 60000); pay(o, o.total, "cash", now - 60000, "sale", "rider"); o.riderCollected = o.total; o.riderHandedOver = 0; o.paymentStatus = "paid"; }
    orders.push(o); const groups = {}; o.items.forEach((l) => (groups[l.station] ||= []).push(l));
    Object.entries(groups).forEach(([station, ls]) => tickets.push(mk({ kotNo: `KOT-${++kn}`, orderId: o.id, orderNo: o.orderNo, tableName: "", orderType: "delivery", station, isAddition: false, status: status === "ready" ? "ready" : status === "preparing" ? "preparing" : "pending", items: ls.map((l) => ({ lineId: l.lineId, name: l.name, qty: l.qty, note: l.note, status: status === "ready" ? "ready" : status === "preparing" ? "preparing" : "pending" })) }, ts)));
  });
  // completed delivery today where the rider still holds cash
  const rd = makeOrder(now - 90 * 60000, { type: "delivery", status: "completed", customer: custs[5], rider: riders[1], deliveryStatus: "delivered" }); pay(rd, rd.total, "cash", now - 60 * 60000, "sale", "rider"); rd.riderCollected = rd.total; rd.riderHandedOver = 0; rd.paymentStatus = "paid"; orders.push(rd);
  tables[tables.length - 1].status = "out_of_service"; tables[tables.length - 2].status = "cleaning";
  const rsv = [tables[12], tables[13]].map((t, i) => mk({ customerName: i ? "Sara Malik" : "Bilal Mehmood", customerPhone: "03001234567", date: new Date(now + 5 * 3600000).toISOString().slice(0, 10), startTime: i ? "20:00" : "19:30", endTime: i ? "21:30" : "21:00", guests: 3, floorId: t.floorId, tableId: t.id, advance: i ? 0 : 1000, advanceMethod: "cash", status: i ? "pending" : "confirmed", notes: "" }));
  rsv.push(mk({ customerName: "Hina Tariq", customerPhone: "03211234567", date: new Date(now + 29 * 3600000).toISOString().slice(0, 10), startTime: "13:00", endTime: "14:30", guests: 4, floorId: tables[14].floorId, tableId: tables[14].id, advance: 0, advanceMethod: "cash", status: "confirmed", notes: "Birthday" }));
  tables[12].status = "reserved";
  // suppliers, inventory, purchases
  const sups = SUPPLIERS.map(([name, company], i) => mk({ name, company, phone: `0300${1000000 + i * 1111}`, address: "Lahore", items: "", openingBalance: 0, notes: "", status: "active" }));
  const inv = INVENTORY.map(([name, category, unit, stock, min, price], i) => mk({ name, category, unit, openingStock: stock + 20, currentStock: name === "Cooking Oil" ? 8 : stock, minStock: min, purchasePrice: price, supplierId: sups[i % sups.length].id, expiry: i % 5 === 0 ? new Date(now + 6 * 86400000).toISOString().slice(0, 10) : "", notes: "" }));
  const purchases = Array.from({ length: 8 }, (_, i) => { const it = [inv[i], inv[(i + 3) % inv.length]]; const lines = it.map((x) => ({ itemId: x.id, name: x.name, qty: int(5, 20), unitPrice: x.purchasePrice })); const total = lines.reduce((s, l) => s + l.qty * l.unitPrice, 0); const paid = i % 3 === 0 ? Math.round(total / 2) : total; return mk({ number: `PUR-${1001 + i}`, supplierId: it[0].supplierId, invoiceNo: `INV-${200 + i}`, date: iso(now - (i * 4 + 1) * 86400000), lines, total, paid, method: "cash", notes: "", payments: [] }, now - (i * 4 + 1) * 86400000); });
  // expenses
  const expenses = []; let en = 1000;
  const addExp = (catName, desc, amount, daysAgo, method = "cash", extra = {}) => { const c = fc(catName); expenses.push(mk({ number: `EXP-${++en}`, categoryId: c.id, categoryName: c.name, classification: c.classification, date: iso(now - daysAgo * 86400000 - int(0, 6) * 3600000), amount, method, description: desc, employeeId: null, supplierId: null, paidBy: "Ali Hassan", notes: "", ...extra }, now - daysAgo * 86400000)); };
  const dom = new Date(now + 5 * 3600000).getUTCDate();
  addExp("Rent", "Restaurant rent", 150000, Math.max(dom - 1, 1), "bank_transfer"); addExp("Rent", "Restaurant rent (last month)", 150000, dom + 29, "bank_transfer");
  [["Electricity", "Electricity bill", 62000, 9], ["Gas", "Gas bill", 24000, 12], ["Water", "Water tanker", 6000, 4], ["Internet", "Internet package", 5500, 15], ["Cleaning", "Cleaning supplies", 7500, 3], ["Maintenance", "AC service", 9000, 18], ["Packing", "Takeaway boxes", 14000, 6], ["Transport", "Delivery bike fuel", 8000, 2], ["Marketing", "Social media ads", 12000, 20], ["Miscellaneous", "Tea & sundries", 2500, 1], ["Repairs", "Kitchen exhaust repair", 11000, 25], ["Electricity", "Electricity bill (last month)", 58000, 39]].forEach(([c, d, a, ago], i) => addExp(c, d, a, ago, i % 3 === 0 ? "easypaisa" : "cash"));
  purchases.forEach((p) => { if (p.paid > 0) { const c = fc("Stock Purchase"); const e = mk({ number: `EXP-${++en}`, categoryId: c.id, categoryName: c.name, classification: c.classification, date: p.date, amount: p.paid, method: "cash", description: `Purchase ${p.number}`, supplierId: p.supplierId, paidBy: "Ali Hassan" }); expenses.push(e); p.payments.push({ expenseId: e.id, amount: p.paid, at: p.date }); } });
  // salaries
  const pm = monthKey(addDays(monthStart(), -1)), cm = monthKey();
  const salaries = [];
  emps.forEach((e, i) => { const basic = e.salaryType === "daily" ? e.basicSalary * 26 : e.basicSalary; [pm, cm].forEach((month) => { const prev = month === pm; const paid = prev ? basic : i % 3 === 0 ? Math.round(basic / 2) : 0; const s = mk({ employeeId: e.id, employeeName: e.name, month, basic, attendanceDays: 26, overtime: 0, bonus: 0, deductions: 0, advanceAdj: 0, payable: basic, paid, status: paid >= basic ? "paid" : paid > 0 ? "partial" : "unpaid", payments: [] }); if (paid > 0) { const c = fc("Employee Salary"); const e2 = mk({ number: `EXP-${++en}`, categoryId: c.id, categoryName: c.name, classification: c.classification, date: iso(now - (prev ? 20 : 2) * 86400000), amount: paid, method: i % 2 ? "bank_transfer" : "cash", description: `Salary ${month} — ${e.name}`, employeeId: e.id, employeeName: e.name, paidBy: "Ali Hassan", salaryId: s.id }); expenses.push(e2); s.payments.push({ expenseId: e2.id, amount: paid, at: e2.date }); } salaries.push(s); }); });
  const advances = [emps[3], emps[6]].map((e) => { const amt = 5000; const c = fc("Employee Advance"); const ex = mk({ number: `EXP-${++en}`, categoryId: c.id, categoryName: c.name, classification: c.classification, date: iso(now - 6 * 86400000), amount: amt, method: "cash", description: `Advance — ${e.name}`, employeeId: e.id, employeeName: e.name, paidBy: "Ali Hassan" }); expenses.push(ex); return mk({ employeeId: e.id, employeeName: e.name, amount: amt, method: "cash", date: ex.date, expenseId: ex.id, recovered: 0, notes: "" }); });
  const income = [["Catering", "Office lunch catering", 28000, 8, "bank_transfer"], ["Catering", "Birthday event", 45000, 17, "cash"], ["Other Income", "Scrap sale", 3500, 5, "cash"], ["Other Income", "Vendor rebate", 6000, 22, "easypaisa"]].map(([c, s, a, ago, m], i) => { const cat = fc(c); return mk({ number: `INC-${1001 + i}`, categoryId: cat.id, categoryName: cat.name, date: iso(now - ago * 86400000), amount: a, method: m, source: s, customerId: null, customerName: "", description: s, notes: "", receivedBy: "Ali Hassan" }); });
  const today = new Date(now + 5 * 3600000).toISOString().slice(0, 10);
  const attendance = emps.filter((e) => e.status === "active").map((e, i) => mk({ employeeId: e.id, employeeName: e.name, date: today, status: i === 4 ? "late" : "present", checkIn: iso(todayStart + (8 + (i % 3)) * 3600000 - 0), checkOut: null, overtimeHours: 0, approved: true, reason: "" }));
  const stock = inv.map((x) => mk({ itemId: x.id, itemName: x.name, type: "opening", qty: x.openingStock, unitCost: x.purchasePrice, reason: "Opening stock", by: "System" }));
  const notes = [["Low stock", "Cooking Oil is below minimum stock.", "warning", "/inventory"], ["Upcoming reservation", "Bilal Mehmood — 7:30 PM tonight (3 guests).", "info", "/reservations"], ["Customer balance", "Several credit customers have outstanding balances.", "info", "/customers"]].map(([title, message, kind, href], i) => mk({ title, message, kind, href, read: 0 }, now - i * 600000));
  // write everything in one transaction
  const put = (store, rows) => db.table(store).bulkAdd(rows);
  await db.transaction("rw", BUSINESS_STORES.map((s) => db.table(s)).concat([db.meta]), async () => {
    await put("floors", floors); await put("diningTables", tables); await put("categories", cats); await put("menuItems", menu); await put("employees", emps); await put("customers", custs);
    await put("orders", orders); await put("payments", payments); await put("kitchenTickets", tickets); await put("reservations", rsv); await put("suppliers", sups); await put("inventory", inv); await put("purchases", purchases);
    await put("expenses", expenses); await put("salaries", salaries); await put("advances", advances); await put("income", income); await put("attendance", attendance); await put("stockMovements", stock); await put("notifications", notes);
    await db.meta.bulkPut([{ key: `counter:${bid}:orders`, value: on }, { key: `counter:${bid}:kot`, value: kn }, { key: `counter:${bid}:expenses`, value: en }, { key: `counter:${bid}:purchases`, value: 1008 }, { key: `counter:${bid}:income`, value: 1004 }]);
  });
  await db.meta.put({ key: "demoSeed", value: { version: SEED_VERSION, at: nowIso() } });
}
export async function ensureDemoSeed() {
  const db = getDb(); const m = await db.meta.get("demoSeed");
  if (!m || m.value.version !== SEED_VERSION) await seedDemo();
}
