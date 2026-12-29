export const remainingOf = (o) => (o.status === "cancelled" ? 0 : Math.max(0, (o.total || 0) - (o.paid || 0)));
export function derivePaymentStatus(o) {
  const paid = o.paid || 0, refunded = o.refunded || 0;
  if (refunded > 0 && refunded >= paid && paid > 0) return "refunded";
  if (refunded > 0) return "partially_refunded";
  if (paid <= 0) return "unpaid";
  return paid >= (o.total || 0) ? "paid" : "partial";
}
export const ACTIVE_STATUSES = ["new", "preparing", "ready", "served"];
