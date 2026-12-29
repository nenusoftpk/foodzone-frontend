const addonSum = (l, k) => (l.addons || []).reduce((s, a) => s + (a[k] || 0), 0);
export const lineTotal = (l) => Math.round((l.price + addonSum(l, "price")) * l.qty);
export const lineCost = (l) => Math.round(((l.cost || 0) + addonSum(l, "cost")) * l.qty);
export function calcOrderTotals(items = [], o = {}) {
  const subtotal = items.reduce((s, l) => s + lineTotal(l), 0);
  const raw = o.discountType === "percent" ? Math.round((subtotal * (o.discountValue || 0)) / 100) : Math.round(o.discountValue || 0);
  const discount = Math.max(0, Math.min(subtotal, raw));
  const tax = o.taxEnabled ? Math.round(((subtotal - discount) * (o.taxRate || 0)) / 100) : 0;
  const service = o.serviceEnabled && items.length ? Math.round(o.serviceAmount || 0) : 0;
  const delivery = Math.round(o.delivery || 0);
  return { subtotal, discount, tax, service, delivery, total: subtotal - discount + tax + service + delivery, itemCount: items.reduce((s, l) => s + l.qty, 0) };
}
