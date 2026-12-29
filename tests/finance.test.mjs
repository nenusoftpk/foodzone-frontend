import test from "node:test";
import assert from "node:assert/strict";
import { computeProfit } from "../src/utils/profitHelpers.js";
import { expectedRegisterCash } from "../src/utils/financeHelpers.js";
import { calcOrderTotals } from "../src/utils/calculations.js";
import { presetRange, inputRange } from "../src/utils/dates.js";

test("spec example: zinger burger + karahi profit", () => {
  const mk = (price, cost, qty) => ({ status: "completed", total: price * qty, discount: 0, refunded: 0, items: [{ price, cost, qty, addons: [] }] });
  const p = computeProfit({ orders: [mk(500, 300, 20), mk(1800, 1200, 5)], operatingExpenses: 2000 });
  assert.equal(p.totalSales, 19000); assert.equal(p.estimatedCost, 12000); assert.equal(p.grossProfit, 7000); assert.equal(p.netProfit, 5000);
});
test("spec cash collection example", () => {
  const order = { status: "completed", total: 100000, discount: 0, refunded: 0, items: [{ price: 100000, cost: 60000, qty: 1 }] };
  const p = computeProfit({ orders: [order], operatingExpenses: 10000 });
  assert.equal(p.grossProfit, 40000); assert.equal(p.netProfit, 30000);
  const expected = expectedRegisterCash({ opening: 5000, cashSales: 60000 + 5000, cashExpenses: 8000 });
  assert.equal(expected, 62000); assert.equal(expected - 60000, 2000);
});
test("losses are negative and tax is not profit", () => {
  const o = { status: "completed", total: 1100, tax: 100, discount: 0, refunded: 0, items: [{ price: 1000, cost: 1200, qty: 1 }] };
  const p = computeProfit({ orders: [o] }); assert.equal(p.netProfit, -200);
});
test("order totals with discount, tax, delivery", () => {
  const t = calcOrderTotals([{ price: 500, qty: 2, addons: [] }], { discountType: "percent", discountValue: 10, taxEnabled: true, taxRate: 5, delivery: 100 });
  assert.equal(t.subtotal, 1000); assert.equal(t.discount, 100); assert.equal(t.tax, 45); assert.equal(t.total, 1045);
});
test("date ranges include whole end day in Karachi", () => {
  const r = inputRange("2026-11-01", "2026-11-01"); assert.equal(new Date(r.to) - new Date(r.from), 86400000 - 1);
  assert.ok(presetRange("this_month").from < presetRange("this_month").to);
});
