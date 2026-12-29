// src/offline/syncEngine.js
import { isOnline } from "./networkStatus";
import { pullAll } from "./pullSync";
import { pushPending } from "./pushSync";

let isSyncing = false;

export const syncEngine = {
  isEnabled: () => true,

  /**
   * Full sync: push offline changes first, then pull latest from backend.
   */
  async sync(ctx) {
    if (!isOnline() || isSyncing) {
      return {
        ok: false,
        reason: isSyncing ? "Already syncing" : "Offline",
      };
    }

    isSyncing = true;
    try {
      const pushResult = await pushPending(ctx);
      const pullResult = await pullAll(ctx);

      return {
        ok: true,
        pushed: pushResult.pushed || 0,
        pulled: pullResult.pulled || 0,
        remaining: pushResult.remaining || 0,
        errors: pushResult.errors || [],
        message: `Synced: ${pushResult.pushed || 0} pushed, ${
          pullResult.pulled || 0
        } pulled`,
      };
    } catch (err) {
      console.error("Sync failed:", err);
      return { ok: false, reason: err.message };
    } finally {
      isSyncing = false;
    }
  },

  async pullChanges(ctx) {
    if (!isOnline()) return { pulled: 0, reason: "Offline" };
    return pullAll(ctx);
  },

  async pushPending(ctx) {
    if (!isOnline()) return { pushed: 0, reason: "Offline" };
    return pushPending(ctx);
  },
};