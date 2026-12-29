// Single source of truth for the estimated item-based profit method.
const addonSum = (l, k) => (l.addons || []).reduce((s, a) => s + (a[k] || 0), 0);
export const itemProfit = (price, cost) => ({ profit: (price || 0) - (cost || 0), margin: price ? Math.round((((price || 0) - (cost || 0)) / price) * 1000) / 10 : 0 });
export function orderFoodTotals(order) {
  let sales = 0, cost = 0, qty = 0;
  for (const l of order.items || []) { sales += (l.price + addonSum(l, "price")) * l.qty; cost += ((l.cost || 0) + addonSum(l, "cost")) * l.qty; qty += l.qty; }
  return { sales: Math.round(sales), cost: Math.round(cost), qty };
}
// Recognised sales = completed orders. Credit sales included; old customer payments & cash collections never included.
export function computeProfit({ orders = [], operatingExpenses = 0, otherIncome = 0, wasteCost = 0 }) {
  const done = orders.filter((o) => o.status === "completed");
  let foodSales = 0, estimatedCost = 0, discounts = 0, refunds = 0, deliveryIncome = 0, serviceIncome = 0, taxCollected = 0, totalSales = 0;
  for (const o of done) {
    const t = orderFoodTotals(o);
    foodSales += t.sales; estimatedCost += t.cost; discounts += o.discount || 0; refunds += o.refunded || 0;
    deliveryIncome += o.delivery || 0; serviceIncome += o.service || 0; taxCollected += o.tax || 0; totalSales += o.total || 0;
  }
  const netFoodSales = foodSales - discounts - refunds;
  const grossProfit = netFoodSales - estimatedCost;
  const netProfit = grossProfit + deliveryIncome + serviceIncome + otherIncome - operatingExpenses - wasteCost;
  return { orderCount: done.length, totalSales, foodSales, discounts, refunds, netFoodSales, estimatedCost, grossProfit, deliveryIncome, serviceIncome, taxCollected, otherIncome, operatingExpenses, wasteCost, netProfit, margin: totalSales ? Math.round((netProfit / totalSales) * 1000) / 10 : 0 };
}
