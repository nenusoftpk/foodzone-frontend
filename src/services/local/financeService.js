import { getDb } from "@/offline/db";
import { err, stamp, need, nextNo, all, inRange } from "./common";
import { computeProfit, orderFoodTotals } from "@/utils/profitHelpers";
import { remainingOf } from "@/utils/orderHelpers";
import { OPERATING, sum } from "@/utils/financeHelpers";
import { dayKey, hourOf, fmtDate, dayStart, addDays } from "@/utils/dates";
import { hasPermission } from "@/utils/permissions";
import { nowIso } from "@/offline/idManager";
import { paySalary, giveAdvance } from "./salaryService";
import { queueOperation } from "@/offline/outbox";
import { paySupplier } from "./inventoryService";

export async function loadPeriod(db, bid, { from, to, customerId } = {}) {
  const [orders, payments, expenses, income, stock] = await Promise.all(["orders", "payments", "expenses", "income", "stockMovements"].map((s) => all(db, s, bid)));
  let os = orders.filter((o) => o.status !== "draft" && inRange(o.createdAt, from, to) || (!from && !to && o.status !== "draft"));
  let pays = payments.filter((p) => !from && !to ? true : inRange(p.createdAt, from, to));
  let inc = income.filter((i) => !from && !to ? true : inRange(i.date, from, to));
  if (customerId) { os = os.filter((o) => o.customerId === customerId); pays = pays.filter((p) => p.customerId === customerId); inc = inc.filter((i) => i.customerId === customerId); }
  return { orders: os, payments: pays, expenses: expenses.filter((e) => !from && !to ? true : inRange(e.date, from, to)), income: inc, waste: stock.filter((m) => ["waste", "damaged", "expired"].includes(m.type) && (!from && !to ? true : inRange(m.createdAt, from, to))), allOrders: orders };
}
export function summarize(d) {
  const operating = sum(d.expenses.filter((e) => OPERATING.includes(e.classification)), (e) => e.amount);
  const otherIncome = sum(d.income, (i) => i.amount);
  const waste = Math.round(sum(d.waste, (m) => Math.abs(m.qty) * (m.unitCost || 0)));
  const profit = computeProfit({ orders: d.orders, operatingExpenses: operating, otherIncome, wasteCost: waste });
  const recv = d.payments.filter((p) => p.type !== "refund");
  const cashReceived = sum(recv.filter((p) => p.method === "cash"), (p) => p.amount);
  const totalReceived = sum(recv, (p) => p.amount);
  const outstanding = sum(d.allOrders.filter((o) => o.status === "completed" && (!d.customerId || o.customerId === d.customerId)), remainingOf);
  return { ...profit, totalIncome: profit.totalSales + otherIncome, totalReceived, cashReceived, onlineReceived: totalReceived - cashReceived, outstanding };
}
export async function financeSummary(ctx, p = {}) {
  need(ctx, "finance.view"); const db = getDb();
  const d = await loadPeriod(db, ctx.businessId, p);
  const s = summarize({ ...d, customerId: p.customerId });
  if (!hasPermission(ctx.user, "finance.viewProfit")) { for (const k of ["estimatedCost", "grossProfit", "netProfit", "margin", "wasteCost"]) s[k] = null; }
  return s;
}
const CAT_BY_TYPE = { dine_in: "Dine-In Sales", takeaway: "Takeaway Sales", delivery: "Delivery Sales" };
export async function financeTables(ctx, p = {}) {
  need(ctx, "finance.view"); const db = getDb(); const bid = ctx.businessId;
  const d = await loadPeriod(db, bid, p); const byOrder = {};
  for (const x of d.allOrders) byOrder[x.id] = x; const pm = {};
  for (const pay of d.payments) if (pay.type !== "refund") (pm[pay.orderId] ||= new Set()).add(pay.method);
  const incomeRows = [
    ...d.orders.filter((o) => o.status === "completed").map((o) => ({ id: o.id, date: o.createdAt, ref: o.orderNo, category: CAT_BY_TYPE[o.type], source: "Order sale", customer: o.customerName || "Walk-in", method: [...(pm[o.id] || [])].join(", ") || "unpaid", amount: o.total, receivedBy: o.cashierName, notes: o.paid < o.total ? `Credit: ${remainingOf(o)} due` : "", auto: true, href: `/orders/${o.id}` })),
    ...d.income.map((i) => ({ id: i.id, date: i.date, ref: i.number, category: i.categoryName, source: i.source, customer: i.customerName || "—", method: i.method, amount: i.amount, receivedBy: i.receivedBy, notes: i.notes, auto: false })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  const transactions = [
    ...d.orders.filter((o) => o.status === "completed").map((o) => ({ id: "s" + o.id, date: o.createdAt, type: "Order Sale", ref: o.orderNo, method: "", in: 0, out: 0, amount: o.total, note: "Recognised sale" })),
    ...d.payments.map((x) => ({ id: "p" + x.id, date: x.createdAt, type: x.type === "refund" ? "Customer Refund" : x.type === "balance" ? "Customer Payment" : "Payment Received", ref: x.orderNo, method: x.method, amount: x.type === "refund" ? -x.amount : x.amount, note: x.location === "rider" ? "Held by rider" : "" })),
    ...d.expenses.map((x) => ({ id: "e" + x.id, date: x.date, type: x.classification === "salary_payment" ? "Salary Payment" : x.classification === "employee_advance" ? "Employee Advance" : x.classification === "stock_purchase" ? "Stock Purchase" : x.classification === "supplier_settlement" ? "Supplier Payment" : "Operating Expense", ref: x.number, method: x.method, amount: -x.amount, note: x.description })),
    ...d.income.map((x) => ({ id: "i" + x.id, date: x.date, type: "Other Income", ref: x.number, method: x.method, amount: x.amount, note: x.source })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  return { incomeRows, transactions };
}
export async function createExpense(ctx, data) {
  const db = getDb(), bid = ctx.businessId;
  need(ctx, "finance.addExpense");
  const cat = await db.financeCategories.get(data.categoryId);
  if (!cat || cat.type !== "expense") throw err("Select an expense category.", "VALIDATION_ERROR");
  const date = data.date || nowIso();

  if (cat.classification === "salary_payment") {
    return paySalary(ctx, { employeeId: data.employeeId, month: data.month, amount: data.amount, method: data.method, date, notes: data.notes });
  }
  if (cat.classification === "employee_advance") {
    return giveAdvance(ctx, { employeeId: data.employeeId, amount: data.amount, method: data.method, date, notes: data.notes });
  }
  if (cat.classification === "supplier_settlement") {
    return paySupplier(ctx, { supplierId: data.supplierId, amount: data.amount, method: data.method, date, notes: data.notes });
  }

  const amount = Math.round(data.amount);
  if (!(amount > 0)) throw err("Enter a valid amount.", "VALIDATION_ERROR");

  const e = await db.transaction("rw", [db.expenses, db.meta], async () => {
    const e = stamp(ctx, {
      number: await nextNo(db, bid, "expenses", "EXP-", 1001),
      categoryId: cat.id,
      categoryName: cat.name,
      classification: cat.classification,
      date,
      amount,
      method: data.method || "cash",
      description: data.description || cat.name,
      employeeId: data.employeeId || null,
      supplierId: data.supplierId || null,
      paidBy: ctx.user?.name,
      notes: data.notes || "",
    });
    await db.expenses.add(e);
    return e;
  });

  await queueOperation(bid, "expenses", "createExpense", e.id, data);

  return e;
}
export async function createIncome(ctx, data) {
  const db = getDb(), bid = ctx.businessId;
  need(ctx, "finance.addIncome");
  const cat = await db.financeCategories.get(data.categoryId);
  if (!cat || cat.type !== "income") throw err("Select an income category.", "VALIDATION_ERROR");
  if (["sales_revenue"].includes(cat.classification)) throw err("Order sales are recorded automatically. Choose an 'other income' category.", "VALIDATION_ERROR");
  const amount = Math.round(data.amount);
  if (!(amount > 0)) throw err("Enter a valid amount.", "VALIDATION_ERROR");
  const cust = data.customerId ? await db.customers.get(data.customerId) : null;

  const i = await db.transaction("rw", [db.income, db.meta], async () => {
    const i = stamp(ctx, {
      number: await nextNo(db, bid, "income", "INC-", 1001),
      categoryId: cat.id,
      categoryName: cat.name,
      date: data.date || nowIso(),
      amount,
      method: data.method || "cash",
      source: data.source || "",
      customerId: cust?.id || null,
      customerName: cust?.name || "",
      description: data.description || "",
      notes: data.notes || "",
      receivedBy: ctx.user?.name,
    });
    await db.income.add(i);
    return i;
  });

  await queueOperation(bid, "income", "createIncome", i.id, data);

  return i;
}

export async function dashboard(ctx, { from, to }) {
  need(ctx, "dashboard.view"); const db = getDb(), bid = ctx.businessId;
  const showFin = hasPermission(ctx.user, "dashboard.finance.view");
  const [d, tables, floors, emps, tickets, resv, atts, cats, menu] = await Promise.all([loadPeriod(db, bid, { from, to }), all(db, "tables", bid), all(db, "floors", bid), all(db, "employees", bid), all(db, "kitchenTickets", bid), all(db, "reservations", bid), all(db, "attendance", bid), all(db, "categories", bid), all(db, "menuItems", bid)]);
  const live = d.orders.filter((o) => o.status !== "cancelled");
  const sales = (t) => sum(live.filter((o) => o.type === t && o.status === "completed"), (o) => o.total);
  const s = summarize({ ...d });
  const today = dayKey(new Date());
  const spanDays = from && to ? (new Date(to) - new Date(from)) / 86400000 : 99;
  const hourly = spanDays <= 1.01;
  const series = {};
  for (const o of live.filter((o) => o.status === "completed")) { const k = hourly ? String(hourOf(o.createdAt)).padStart(2, "0") + ":00" : dayKey(o.createdAt); series[k] = (series[k] || 0) + o.total; }
  const salesSeries = Object.keys(series).sort().map((k) => ({ label: hourly ? k : fmtDate(k + "T12:00:00Z").slice(0, 6), sales: series[k] }));
  const ie = {};
  for (const o of live.filter((o) => o.status === "completed")) { const k = dayKey(o.createdAt); (ie[k] ||= { income: 0, expenses: 0 }).income += o.total; }
  for (const e of d.expenses.filter((e) => OPERATING.includes(e.classification))) { const k = dayKey(e.date); (ie[k] ||= { income: 0, expenses: 0 }).expenses += e.amount; }
  const incomeExpense = Object.keys(ie).sort().slice(-14).map((k) => ({ label: fmtDate(k + "T12:00:00Z").slice(0, 6), ...ie[k] }));
  const types = ["dine_in", "takeaway", "delivery"].map((t) => ({ name: { dine_in: "Dine-In", takeaway: "Takeaway", delivery: "Delivery" }[t], value: live.filter((o) => o.type === t).length }));
  const qty = {};
  for (const o of live.filter((o) => o.status === "completed")) for (const l of o.items) { const q = (qty[l.itemId] ||= { itemId: l.itemId, name: l.name.replace(/ \(.*\)$/, ""), qty: 0, amount: 0 }); q.qty += l.qty; q.amount += (l.price + (l.addons || []).reduce((a, x) => a + x.price, 0)) * l.qty; }
  const top = Object.values(qty).sort((a, b) => b.qty - a.qty).slice(0, 5);
  const floorStatus = floors.sort((a, b) => a.order - b.order).map((f) => { const ts = tables.filter((t) => t.floorId === f.id); return { id: f.id, name: f.name, total: ts.length, available: ts.filter((t) => t.status === "available").length, occupied: ts.filter((t) => t.status === "occupied").length, reserved: ts.filter((t) => t.status === "reserved").length }; });
  const recent = [...d.orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6).map((o) => ({ id: o.id, orderNo: o.orderNo, type: o.type, table: o.tableName, customer: o.customerName, total: o.total, status: o.status }));
  const onDuty = new Set(atts.filter((a) => a.date === today && ["present", "late", "half_day"].includes(a.status) && !a.checkOut).map((a) => a.employeeId)).size;
  const fin = showFin ? { totalReceived: s.totalReceived, outstanding: s.outstanding, expenses: s.operatingExpenses, netProfit: hasPermission(ctx.user, "finance.viewProfit") ? s.netProfit : null, totalSales: s.totalSales } : null;
  return { counts: { orders: live.length, dineIn: sales("dine_in"), takeaway: sales("takeaway"), delivery: sales("delivery"), activeTables: tables.filter((t) => t.status === "occupied").length, totalTables: tables.length, employees: emps.filter((e) => e.status === "active").length, onDuty, kitchen: tickets.filter((t) => ["pending", "preparing"].includes(t.status)).length, deliveries: live.filter((o) => o.type === "delivery" && !["delivered", "failed", "returned", "cancelled"].includes(o.deliveryStatus || "")).length, reservations: resv.filter((r) => r.date >= today && ["pending", "confirmed"].includes(r.status)).length, todayExpenses: sum((await all(db, "expenses", bid)).filter((e) => dayKey(e.date) === today && OPERATING.includes(e.classification)), (e) => e.amount) }, fin, salesSeries, incomeExpense: showFin ? incomeExpense : [], types, top, floorStatus, recent };
}

const group = (rows, keyFn, init, add) => { const m = {}; for (const r of rows) add((m[keyFn(r)] ||= init(keyFn(r))), r); return Object.values(m); };
import { REPORTS } from "@/constants/reports";
export async function report(ctx, { type, from, to }) {
  need(ctx, "reports.view"); const db = getDb(), bid = ctx.businessId;
  const d = await loadPeriod(db, bid, { from, to }); const done = d.orders.filter((o) => o.status === "completed");
  const cats = Object.fromEntries((await all(db, "categories", bid)).map((c) => [c.id, c.name])); const menu = Object.fromEntries((await all(db, "menuItems", bid)).map((m) => [m.id, m]));
  const money = ["sales", "cost", "profit", "amount", "total", "paid", "balance", "remaining", "expenses", "net", "gross", "payable", "refunded"];
  const lineRows = () => done.flatMap((o) => o.items.map((l) => ({ o, l, cat: cats[menu[l.itemId]?.categoryId] || "Other", sales: (l.price + (l.addons || []).reduce((a, x) => a + x.price, 0)) * l.qty, cost: ((l.cost || 0) + (l.addons || []).reduce((a, x) => a + (x.cost || 0), 0)) * l.qty })));
  let cols = [], rows = [];
  switch (type) {
    case "sales_daily": cols = [["date", "Date"], ["orders", "Orders"], ["sales", "Sales"]]; rows = group(done, (o) => dayKey(o.createdAt), (k) => ({ date: fmtDate(k + "T12:00:00Z"), k, orders: 0, sales: 0 }), (r, o) => { r.orders++; r.sales += o.total; }).sort((a, b) => b.k.localeCompare(a.k)); break;
    case "sales_type": cols = [["name", "Order Type"], ["orders", "Orders"], ["sales", "Sales"]]; rows = group(done, (o) => o.type, (k) => ({ name: k, orders: 0, sales: 0 }), (r, o) => { r.orders++; r.sales += o.total; }); break;
    case "sales_floor": cols = [["name", "Floor"], ["orders", "Orders"], ["sales", "Sales"]]; rows = group(done.filter((o) => o.type === "dine_in"), (o) => o.floorName || "—", (k) => ({ name: k, orders: 0, sales: 0 }), (r, o) => { r.orders++; r.sales += o.total; }); break;
    case "sales_employee": cols = [["name", "Employee"], ["orders", "Orders"], ["sales", "Sales"]]; rows = group(done, (o) => o.waiterName || o.cashierName || "—", (k) => ({ name: k, orders: 0, sales: 0 }), (r, o) => { r.orders++; r.sales += o.total; }); break;
    case "sales_category": case "profit_category": cols = [["name", "Category"], ["qty", "Qty"], ["sales", "Sales"], ["cost", "Est. Cost"], ["profit", "Est. Profit"]]; rows = group(lineRows(), (x) => x.cat, (k) => ({ name: k, qty: 0, sales: 0, cost: 0, profit: 0 }), (r, x) => { r.qty += x.l.qty; r.sales += x.sales; r.cost += x.cost; r.profit += x.sales - x.cost; }); break;
    case "sales_item": case "profit_item": cols = [["name", "Item"], ["qty", "Qty"], ["sales", "Sales"], ["cost", "Est. Cost"], ["profit", "Est. Profit"]]; rows = group(lineRows(), (x) => x.l.name, (k) => ({ name: k, qty: 0, sales: 0, cost: 0, profit: 0 }), (r, x) => { r.qty += x.l.qty; r.sales += x.sales; r.cost += x.cost; r.profit += x.sales - x.cost; }); break;
    case "profit_daily": cols = [["date", "Date"], ["sales", "Net Food Sales"], ["cost", "Est. Cost"], ["gross", "Gross Profit"], ["expenses", "Operating Exp."], ["net", "Net Profit"]];
      { const days = new Set([...done.map((o) => dayKey(o.createdAt)), ...d.expenses.map((e) => dayKey(e.date))]); rows = [...days].sort().reverse().map((k) => { const s = summarize({ orders: done.filter((o) => dayKey(o.createdAt) === k), expenses: d.expenses.filter((e) => dayKey(e.date) === k), income: d.income.filter((i) => dayKey(i.date) === k), waste: [], payments: [], allOrders: [] }); return { date: fmtDate(k + "T12:00:00Z"), sales: s.netFoodSales, cost: s.estimatedCost, gross: s.grossProfit, expenses: s.operatingExpenses, net: s.netProfit }; }); } break;
    case "payments_method": cols = [["name", "Method"], ["count", "Payments"], ["amount", "Received"], ["refunded", "Refunded"]]; rows = group(d.payments, (p) => p.method, (k) => ({ name: k, count: 0, amount: 0, refunded: 0 }), (r, p) => { if (p.type === "refund") r.refunded += p.amount; else { r.count++; r.amount += p.amount; } }); break;
    case "unpaid": cols = [["orderNo", "Order"], ["date", "Date"], ["customerName", "Customer"], ["total", "Total"], ["paid", "Paid"], ["remaining", "Remaining"]]; rows = d.orders.filter((o) => o.status === "completed" && remainingOf(o) > 0).map((o) => ({ orderNo: o.orderNo, date: fmtDate(o.createdAt), customerName: o.customerName || "—", total: o.total, paid: o.paid, remaining: remainingOf(o) })); break;
    case "refunds": cols = [["orderNo", "Order"], ["date", "Date"], ["method", "Method"], ["amount", "Amount"], ["reason", "Reason"]]; rows = d.payments.filter((p) => p.type === "refund").map((p) => ({ orderNo: p.orderNo, date: fmtDate(p.createdAt), method: p.method, amount: p.amount, reason: p.reference })); break;
    case "customer_balances": cols = [["name", "Customer"], ["phone", "Mobile"], ["orders", "Credit Orders"], ["balance", "Balance"]]; rows = group(d.allOrders.filter((o) => o.status === "completed" && remainingOf(o) > 0 && o.customerId), (o) => o.customerId, () => ({ name: "", phone: "", orders: 0, balance: 0 }), (r, o) => { r.name = o.customerName; r.phone = o.customerPhone; r.orders++; r.balance += remainingOf(o); }); break;
    case "expenses_category": cols = [["name", "Category"], ["count", "Entries"], ["amount", "Amount"]]; rows = group(d.expenses, (e) => e.categoryName, (k) => ({ name: k, count: 0, amount: 0 }), (r, e) => { r.count++; r.amount += e.amount; }); break;
    case "salaries": cols = [["employeeName", "Employee"], ["month", "Month"], ["payable", "Payable"], ["paid", "Paid"], ["remaining", "Remaining"]]; rows = (await all(db, "salaries", bid)).map((s) => ({ ...s, remaining: s.payable - s.paid })); break;
    case "inventory": cols = [["name", "Item"], ["currentStock", "Stock"], ["minStock", "Minimum"], ["unit", "Unit"]]; rows = await all(db, "inventory", bid); break;
    case "supplier_balances": { const ps = await all(db, "purchases", bid); cols = [["name", "Supplier"], ["total", "Purchases"], ["paid", "Paid"], ["balance", "Outstanding"]]; rows = (await all(db, "suppliers", bid)).map((s) => { const x = ps.filter((p) => p.supplierId === s.id); const t = sum(x, (p) => p.total), p = sum(x, (p) => p.paid); return { name: s.name, total: t, paid: p, balance: (s.openingBalance || 0) + t - p }; }); } break;
    case "cash_collections": cols = [["number", "No."], ["date", "Date"], ["expected", "Expected"], ["counted", "Counted"], ["difference", "Difference"], ["collected", "Collected"], ["net", "Est. Net Profit"]]; rows = (await all(db, "cashCollections", bid)).filter((c) => inRange(c.createdAt, from, to)).map((c) => ({ number: c.number, date: fmtDate(c.createdAt), expected: c.expectedCash, counted: c.countedCash, difference: c.difference, collected: c.collected, net: c.estimatedNetProfit })); break;
    default: throw err("Unknown report.");
  }
  const showCost = hasPermission(ctx.user, "finance.viewProfit");
  const hide = !showCost ? ["cost", "profit", "gross", "net"] : [];
  const columns = cols.filter(([k]) => !hide.includes(k)).map(([key, header]) => ({ key, header, money: money.includes(key) }));
  return { columns, rows: rows.map((r) => Object.fromEntries(columns.map((c) => [c.key, r[c.key]]))) };
}
