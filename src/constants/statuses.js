export const ORDER_STATUSES = ["draft", "new", "preparing", "ready", "served", "completed", "cancelled"];
export const PAYMENT_STATUSES = ["unpaid", "partial", "paid", "partially_refunded", "refunded"];
export const ORDER_TYPES = [{ value: "dine_in", label: "Dine-In" }, { value: "takeaway", label: "Takeaway" }, { value: "delivery", label: "Delivery" }];
export const typeLabel = (v) => ORDER_TYPES.find((t) => t.value === v)?.label || v;
export const TABLE_STATUS = {
  available: { label: "Available", box: "border-success bg-green-50 text-green-800", dot: "bg-success" },
  occupied: { label: "Occupied", box: "border-danger bg-red-50 text-red-800", dot: "bg-danger" },
  reserved: { label: "Reserved", box: "border-purple bg-purple-50 text-purple-800", dot: "bg-purple" },
  cleaning: { label: "Cleaning", box: "border-warning bg-yellow-50 text-yellow-800", dot: "bg-warning" },
  out_of_service: { label: "Out of Service", box: "border-slate-400 bg-slate-100 text-slate-600", dot: "bg-slate-400" },
};
const G = "bg-green-100 text-green-800", R = "bg-red-100 text-red-800", Y = "bg-yellow-100 text-yellow-800", B = "bg-blue-100 text-blue-800", P = "bg-purple-100 text-purple-800", S = "bg-slate-100 text-slate-700", O = "bg-orange-100 text-orange-800";
export const BADGE = {
  draft: S, held: S, new: B, preparing: Y, ready: G, served: P, completed: G, cancelled: R,
  unpaid: R, partial: O, paid: G, partially_refunded: O, refunded: P,
  pending: Y, confirmed: B, arrived: G, no_show: R, assigned: B, on_the_way: B, delivered: G, failed: R, returned: O,
  active: G, inactive: S, resigned: S, archived: S, on_leave: Y, present: G, absent: R, late: O, half_day: O, leave: Y,
  available: G, occupied: R, reserved: P, cleaning: Y, out_of_service: S, in_stock: G, low: O, out: R,
  cash: G, easypaisa: G, jazzcash: O, bank_transfer: B, card: P, other: S, finalized: G, reversed: R, unread: B,
};
export const label = (v) => String(v ?? "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
