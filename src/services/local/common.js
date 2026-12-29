import { uid, nowIso } from "@/offline/idManager";
import { hasPermission } from "@/utils/permissions";
export const err = (message, code = "ERROR", errors = []) => Object.assign(new Error(message), { code, errors });
export const stamp = (ctx, extra = {}) => ({ id: uid(), businessId: ctx.businessId, createdAt: nowIso(), updatedAt: nowIso(), createdBy: ctx.user?.id || null, ...extra });
// common.js – replace the whole nextNo function
export async function nextNo(db, bid, name, prefix, start = 1001) {
  const key = `counter:${bid}:${name}`;
  const row = await db.meta.get(key);
  let n = (row?.value || start - 1) + 1;

  // Safety: never go below the highest number already stored for this business
  // (covers the rare case that meta was never bumped after a pull)
  try {
    const store =
      name === "orders" ? "orders" :
        name === "kot" ? "kitchenTickets" :
          null;

    if (store) {
      const field = name === "orders" ? "orderNo" : "kotNo";
      const rows = await db.table(store).where("businessId").equals(String(bid)).toArray();
      const re = new RegExp(`^${prefix}(\\d+)$`, "i");
      let max = 0;
      for (const r of rows) {
        const m = String(r[field] || "").match(re);
        if (m) max = Math.max(max, parseInt(m[1], 10));
      }
      if (max >= n) n = max + 1;
    }
  } catch (_) { /* ignore – fall back to pure counter */ }

  await db.meta.put({ key, value: n });
  return `${prefix}${n}`;
}
export const need = (ctx, perm) => { if (!hasPermission(ctx.user, perm)) throw err(`You do not have permission (${perm}).`, "FORBIDDEN"); };
export const getSettings = (db, bid) => db.settings.where("businessId").equals(bid).first();
export const all = (db, store, bid) => {
  const key = bid == null || bid === "" ? null : String(bid);
  if (key == null) {
    throw Object.assign(new Error("No business selected. Please log in again."), {
      code: "NO_BUSINESS",
    });
  }
  return db
    .table(store === "tables" ? "diningTables" : store)
    .where("businessId")
    .equals(key)
    .toArray();
};
export const inRange = (iso, from, to) => !!iso && (!from || iso >= from) && (!to || iso <= to);
export const notify = (db, bid, { title, message, kind = "info", href = null, key = null }) =>
  db.notifications.put({ id: key ? `${bid}:${key}` : uid(), businessId: bid, title, message, kind, href, read: 0, createdAt: nowIso(), updatedAt: nowIso() });
