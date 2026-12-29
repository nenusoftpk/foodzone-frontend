import Dexie from "dexie";
import { STORES, SCHEMA_VERSION } from "./schema";
let _db = null;
// Never touch IndexedDB during SSR: the DB is created lazily in the browser only.
export function getDb() {
  if (typeof window === "undefined") throw new Error("Local database is only available in the browser.");
  if (!_db) { _db = new Dexie("restaurant-pos-db"); _db.version(SCHEMA_VERSION).stores(STORES); }
  return _db;
}
export async function requestPersistentStorage() {
  try { if (navigator.storage?.persist) return await navigator.storage.persist(); } catch {}
  return false;
}
export async function storageEstimate() {
  try { if (navigator.storage?.estimate) { const e = await navigator.storage.estimate(); return { usage: e.usage || 0, quota: e.quota || 0 }; } } catch {}
  return { usage: 0, quota: 0 };
}
export function friendlyDbError(e) {
  if (e?.name === "QuotaExceededError" || /quota/i.test(e?.message || "")) return "Insufficient storage: free up space or export a backup.";
  return e?.message || "Unable to save record.";
}
