"use client";

import { useEffect, useRef } from "react";
import { useDispatch, useSelector, useStore } from "react-redux";
import { setOnline, setPending } from "@/redux/slices/syncSlice";
import { isOnline, subscribeNetwork } from "@/offline/networkStatus";
import { syncEngine } from "@/offline/syncEngine";
import { countPending } from "@/offline/outbox";
import { baseApi } from "@/redux/api/baseApi";

/**
 * Tracks online/offline and runs push→pull when connectivity returns.
 */
export function useNetworkStatus() {
  const dispatch = useDispatch();
  const store = useStore();
  const user = useSelector((s) => s.auth.user);
  const userRef = useRef(user);
  userRef.current = user;

  const wasOnline = useRef(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  useEffect(() => {
    const refreshPending = async () => {
      const u = userRef.current;
      const bid = u?.businessId;
      if (!bid) {
        dispatch(setPending(0));
        return;
      }
      try {
        const n = await countPending(bid);
        dispatch(setPending(n));
      } catch {
        /* ignore */
      }
    };

    const runSync = async (reason = "online") => {
      const u = userRef.current;
      if (!u?.businessId) return;
      if (!isOnline()) return;

      // Prefer token on user; fallback to pos_session
      let token = u.token;
      if (!token && typeof window !== "undefined") {
        try {
          const raw = localStorage.getItem("pos_session");
          const s = raw ? JSON.parse(raw) : null;
          token = s?.token || s?.user?.token || null;
        } catch {
          /* ignore */
        }
      }
      if (!token) {
        console.warn("[sync] skip – no token", reason);
        return;
      }

      const ctx = {
        user: { ...u, token },
        businessId: u.businessId,
      };

      try {
        const result = await syncEngine.sync(ctx);
        console.info("[sync]", reason, result);

        if (result?.ok) {
          // Refresh lists that may have changed after push/pull
          dispatch(
            baseApi.util.invalidateTags([
              "tables",
              "floors",
              "orders",
              "customers",
              "employees",
              "menuItems",
              "categories",
              "inventory",
              "suppliers",
              "Dashboard",
              "notifications",
              "Settings",
            ])
          );
        }
      } catch (err) {
        console.warn("[sync] failed", reason, err);
      } finally {
        await refreshPending();
      }
    };

    const onNetwork = () => {
      const online = isOnline();
      dispatch(setOnline(online));

      if (online && !wasOnline.current) {
        // Transition: offline → online
        runSync("reconnect");
      }
      wasOnline.current = online;
    };

    // Initial status
    dispatch(setOnline(isOnline()));
    wasOnline.current = isOnline();

    const unsub = subscribeNetwork(onNetwork);

    // If already online with a logged-in user, sync once (covers reload)
    if (isOnline() && userRef.current?.businessId) {
      runSync("mount");
    } else {
      refreshPending();
    }

    return unsub;
  }, [dispatch, store, user?.id, user?.businessId]);
}