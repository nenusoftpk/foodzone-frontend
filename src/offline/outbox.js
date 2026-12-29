import { getDb } from "./db";
import { uid, nowIso } from "./idManager";
import { ENV } from "@/config/env";

/**
 * Queue a local change for later push to the backend.
 * Only when the app is in remote mode.
 */
export async function queueOperation(businessId, entity, op, recordId, payload) {
  const remote =
    ENV?.mode === "remote" ||
    process.env.NEXT_PUBLIC_DATA_MODE === "remote";

  if (!remote) return null;
  if (!businessId) return null;

  const rec = {
    id: uid(),
    businessId: String(businessId),
    entity: entity || "special",
    op, // "create" | "update" | "remove" | special op name
    recordId: recordId != null ? String(recordId) : null,
    payload: payload ?? null,
    idempotencyKey: uid(),
    status: "pending", // pending | synced | failed | conflict
    attempts: 0,
    lastError: null,
    conflict: false,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };

  await getDb().outbox.add(rec);
  return rec;
}

/** Pending count for UI badge */
export async function countPending(businessId) {
  if (!businessId) return 0;
  return getDb()
    .outbox.where("businessId")
    .equals(String(businessId))
    .filter((r) => r.status === "pending" || r.status === "failed")
    .count();
}