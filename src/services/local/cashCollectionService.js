import { getDb } from "@/offline/db";
import { nowIso } from "@/offline/idManager";
import { err, stamp, need, nextNo, all, getSettings, inRange } from "./common";
import { loadPeriod, summarize } from "./financeService";
import { expectedRegisterCash, sum } from "@/utils/financeHelpers";
import { remainingOf } from "@/utils/orderHelpers";
import { queueOperation } from "@/offline/outbox";
import { dayStart } from "@/utils/dates";

const liveCollections = (cs, register) => cs.filter((c) => c.status === "finalized" && (!register || c.register === register)).sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
export async function cashPosition(ctx, p = {}) {
  need(ctx, "cashCollection.view"); const db = getDb(), bid = ctx.businessId; const register = p.register || "main";
  const [cs, movements, settings] = await Promise.all([all(db, "cashCollections", bid), all(db, "cashMovements", bid), getSettings(db, bid)]);
  const last = liveCollections(cs, register).pop();
  const from = p.from || (last ? new Date(new Date(last.periodEnd).getTime() + 1).toISOString() : dayStart().toISOString());
  const to = p.to || nowIso();
  const opening = p.openingCash != null ? Math.round(p.openingCash) : last ? last.remainingCash : settings?.openingCash || 0;
  const d = await loadPeriod(db, bid, { from, to });
  const s = summarize({ ...d });
  const rec = d.payments.filter((x) => x.type !== "refund" && x.location !== "rider");
  const cashSales = sum(rec.filter((x) => x.method === "cash" && x.type === "sale"), (x) => x.amount);
  const prevBalCash = sum(rec.filter((x) => x.method === "cash" && x.type === "balance"), (x) => x.amount);
  const online = {}; for (const x of d.payments.filter((x) => x.method !== "cash" && x.type !== "refund")) online[x.method] = (online[x.method] || 0) + x.amount;
  const onlinePaid = {}; for (const e of d.expenses.filter((e) => e.method !== "cash")) onlinePaid[e.method] = (onlinePaid[e.method] || 0) + e.amount;
  const mv = movements.filter((m) => inRange(m.createdAt, from, to));
  const sm = (t) => sum(mv.filter((m) => m.type === t), (m) => m.amount);
  const cashExpenses = sum(d.expenses.filter((e) => e.method === "cash"), (e) => e.amount);
  const cashRefunds = sum(d.payments.filter((x) => x.type === "refund" && x.method === "cash"), (x) => x.amount);
  const otherCashReceipts = sum(d.income.filter((i) => i.method === "cash"), (i) => i.amount);
  const expected = expectedRegisterCash({ opening, cashSales: cashSales + prevBalCash, otherCashReceipts, riderHandovers: sm("handover"), cashAdded: sm("add"), cashExpenses, cashRefunds, cashRemoved: sm("remove"), previousCollections: 0 });
  const done = d.orders.filter((o) => o.status === "completed");
  const allDone = d.allOrders.filter((o) => o.status === "completed");
  const periodUnpaid = sum(done, remainingOf);
  const byCustomer = {}; for (const o of allDone.filter((o) => remainingOf(o) > 0 && o.customerId)) { const c = (byCustomer[o.customerId] ||= { customerId: o.customerId, name: o.customerName, balance: 0 }); c.balance += remainingOf(o); }
  return {
    register, periodStart: from, periodEnd: to, openingCash: opening, lastCollectionNo: last?.number || null,
    totalSales: s.totalSales, foodSales: s.foodSales, estimatedItemCost: s.estimatedCost, discounts: s.discounts, refunds: s.refunds, deliveryIncome: s.deliveryIncome, otherIncome: s.otherIncome,
    cashReceived: cashSales, prevBalancesReceived: prevBalCash, onlinePayments: online, onlineTotal: sum(Object.values(online), (x) => x), onlineExpenses: sum(Object.values(onlinePaid), (x) => x), onlineExpenseBreakdown: onlinePaid,
    cashExpenses, cashRefunds, otherCashReceipts, riderHandovers: sm("handover"), cashAdded: sm("add"), cashRemoved: sm("remove"),
    operatingExpenses: s.operatingExpenses, estimatedGrossProfit: s.grossProfit, estimatedNetProfit: s.netProfit,
    periodUnpaidSales: periodUnpaid, outstandingTotal: sum(Object.values(byCustomer), (c) => c.balance), previousOutstanding: sum(Object.values(byCustomer), (c) => c.balance) - periodUnpaid, outstandingByCustomer: Object.values(byCustomer).sort((a, b) => b.balance - a.balance),
    cashWithRiders: sum(d.allOrders, (o) => (o.riderCollected || 0) - (o.riderHandedOver || 0)), expectedCash: expected,
    refs: { orders: done.map((o) => o.orderNo), payments: d.payments.length, expenses: d.expenses.length },
  };
}
export async function createCollection(ctx, f) {
  need(ctx, "cashCollection.create");
  const db = getDb(), bid = ctx.businessId;
  if (!f.confirm) throw err("Please confirm the cash collection.", "VALIDATION_ERROR");
  const pos = await cashPosition(ctx, { from: f.from, to: f.to, register: f.register, openingCash: f.openingCash });
  const counted = Math.round(f.countedCash);
  const collect = Math.round(f.amountToCollect);
  const diff = counted - pos.expectedCash;
  if (!(counted >= 0)) throw err("Enter the counted cash.", "VALIDATION_ERROR");
  if (diff !== 0 && !f.differenceReason?.trim()) throw err("A reason is required for a cash shortage or excess.", "VALIDATION_ERROR");
  if (!(collect > 0) || collect > counted) throw err("Amount to collect must be more than 0 and not more than the counted cash.", "VALIDATION_ERROR");
  const cs = await all(db, "cashCollections", bid);
  const last = liveCollections(cs, pos.register).pop();
  if (last && pos.periodStart <= last.periodEnd) throw err(`This period overlaps collection ${last.number}.`, "CONFLICT");

  const rec = await db.transaction("rw", [db.cashCollections, db.meta], async () => {
    const rec = stamp(ctx, {
      ...pos,
      number: await nextNo(db, bid, "cashCollections", "CC-", 1001),
      status: "finalized",
      shift: f.shift || "",
      countedCash: counted,
      expectedCash: pos.expectedCash,
      difference: diff,
      differenceReason: f.differenceReason || "",
      collected: collect,
      remainingCash: counted - collect,
      collectedBy: f.collectedBy || ctx.user?.name,
      handedOverBy: f.handedOverBy || "",
      notes: f.notes || "",
      collectedAt: nowIso(),
      immutable: true,
    });
    await db.cashCollections.add(rec);
    return rec;
  });

  await queueOperation(bid, "cashCollections", "createCollection", rec.id, f);

  return rec;
}
export async function reverseCollection(ctx, { id, reason }) {
  need(ctx, "cashCollection.create");
  const db = getDb();
  if (!reason?.trim()) throw err("A reversal reason is required.", "VALIDATION_ERROR");
  const c = await db.cashCollections.get(id);
  if (!c) throw err("Collection not found.", "NOT_FOUND");
  const latest = liveCollections(await all(db, "cashCollections", ctx.businessId), c.register).pop();
  if (c.status !== "finalized" || latest?.id !== c.id) throw err("Only the latest finalized collection can be reversed.", "CONFLICT");

  await db.cashCollections.put({
    ...c,
    status: "reversed",
    reversal: { reason, by: ctx.user?.name, at: nowIso() },
  });

  await queueOperation(ctx.businessId, "cashCollections", "reverseCollection", id, {
    id,
    reason,
  });

  return { ok: true };
}
